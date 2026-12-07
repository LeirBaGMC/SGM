import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import {
  SQSClient,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} from "@aws-sdk/client-sqs";
import { PrismaService } from "../prisma/prisma.service";
import { EventsService } from "../events/events.service";
import { Notifications } from "./notifications";
import { day } from "./recurrence";

const MAIL_ERROR_MESSAGES = new Map([
  ["AccessDeniedException", "El proveedor denegó el permiso de envío"],
  ["AccountSuspendedException", "La cuenta de correo está suspendida"],
  ["BadRequestException", "El proveedor rechazó la solicitud de envío"],
  ["ConfigurationSetDoesNotExistException", "La configuración de envío no existe"],
  ["MailFromDomainNotVerifiedException", "El dominio del remitente no está verificado"],
  ["MessageRejected", "El proveedor rechazó el mensaje"],
  ["NotFoundException", "El proveedor no encontró un recurso de envío"],
  ["SendingPausedException", "El proveedor tiene los envíos en pausa"],
  ["TooManyRequestsException", "Se excedió el límite de solicitudes del proveedor"],
  ["ThrottlingException", "Se excedió el límite de solicitudes del proveedor"],
  ["CredentialsProviderError", "No se pudieron obtener credenciales para el proveedor"],
  ["EAUTH", "Falló la autenticación SMTP"],
  ["ECONNECTION", "Falló la conexión SMTP"],
  ["ECONNREFUSED", "El servidor SMTP rechazó la conexión"],
  ["EDNS", "Falló la resolución DNS del servidor SMTP"],
  ["EENVELOPE", "El servidor SMTP rechazó el sobre"],
  ["EMESSAGE", "El servidor SMTP rechazó el mensaje"],
  ["ESOCKET", "Falló el socket SMTP"],
  ["ETIMEDOUT", "Se agotó el tiempo de espera del servidor SMTP"],
]);

function mailFailure(error: unknown): { code: string; message: string } {
  const failure = error && typeof error === "object"
    ? error as { code?: unknown; name?: unknown; message?: unknown }
    : {};
  const code = [failure.code, failure.name].find(
    (key): key is string => typeof key === "string" && MAIL_ERROR_MESSAGES.has(key),
  ) ?? "MAIL_SEND_FAILED";
  // El proveedor puede incluir direcciones, contenido o credenciales en el mensaje.
  const unverified = code === "MessageRejected" && typeof failure.message === "string"
    && /email address is not verified|identities failed the check/i.test(failure.message);
  return {
    code,
    message: unverified
      ? "SES rechazó el envío porque hay una identidad sin verificar"
      : MAIL_ERROR_MESSAGES.get(code) ?? "El proveedor no confirmó el envío",
  };
}

export abstract class MailProvider {
  abstract send(
    to: string,
    subject: string,
    text: string,
    id: string,
  ): Promise<string>;
}
class SmtpProvider extends MailProvider {
  private readonly client = require("nodemailer").createTransport({
    host: process.env.SMTP_HOST ?? "mailpit",
    port: Number(process.env.SMTP_PORT ?? 1025),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
  });
  async send(to: string, subject: string, text: string, id: string) {
    const result = await this.client.sendMail({
      from: process.env.MAIL_FROM ?? "sgm@example.test",
      to,
      subject,
      text,
      messageId: `<${id}@sgm.local>`,
    });
    if (!result.accepted.length) throw Error("SMTP no aceptó el correo");
    return String(result.messageId);
  }
}
class SesProvider extends MailProvider {
  private readonly client = new SESv2Client({
    region: process.env.AWS_REGION ?? "us-east-1",
    maxAttempts: 1,
  });
  async send(to: string, subject: string, text: string) {
    const result = await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: process.env.MAIL_FROM,
        Destination: { ToAddresses: [to] },
        Content: {
          Simple: {
            Subject: { Data: subject },
            Body: { Text: { Data: text } },
          },
        },
      }),
      { abortSignal: AbortSignal.timeout(15000) },
    );
    if (!result.MessageId) throw Error("SES no confirmó el correo");
    return result.MessageId;
  }
}
export function mailProvider() {
  return process.env.MAIL_PROVIDER === "ses"
    ? new SesProvider()
    : new SmtpProvider();
}
export abstract class SchedulerSource {
  abstract poll(
    run: (fecha: string, origin: string) => Promise<unknown>,
    signal: AbortSignal,
  ): Promise<void>;
}
class CronSource extends SchedulerSource {
  async poll() {
    /* El cron llama al endpoint protegido. */
  }
}
class SqsSource extends SchedulerSource {
  private readonly client = new SQSClient({
    region: process.env.AWS_REGION ?? "us-east-1",
  });
  async poll(
    run: (fecha: string, origin: string) => Promise<unknown>,
    abortSignal: AbortSignal,
  ) {
    const QueueUrl = process.env.SQS_DAILY_REVIEW_URL;
    if (!QueueUrl) throw Error("Falta SQS_DAILY_REVIEW_URL");
    const result = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl,
        WaitTimeSeconds: 10,
        MaxNumberOfMessages: 5,
        VisibilityTimeout: 120,
      }),
      { abortSignal },
    );
    for (const msg of result.Messages ?? []) {
      const data = JSON.parse(msg.Body ?? "{}") as {
        scheduledTime?: string;
        fecha?: string;
      };
      const fecha =
        data.fecha ??
        (data.scheduledTime ? day(new Date(data.scheduledTime)) : day());
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
        !Number.isFinite(Date.parse(fecha)) ||
        new Date(fecha).toISOString().slice(0, 10) !== fecha
      )
        throw Error("Fecha SQS inválida");
      await run(fecha, "SQS");
      await this.client.send(
        new DeleteMessageCommand({
          QueueUrl,
          ReceiptHandle: msg.ReceiptHandle,
        }),
        { abortSignal },
      );
    }
  }
}
export function schedulerSource() {
  return process.env.SCHEDULER_SOURCE === "sqs"
    ? new SqsSource()
    : new CronSource();
}
@Injectable()
export class Workers implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(Workers.name);
  private readonly stop = new AbortController();
  private timer?: NodeJS.Timeout;
  private polling?: NodeJS.Timeout;
  private checking = false;
  private startupComplete = false;
  constructor(
    private readonly db: PrismaService,
    private readonly events: EventsService,
    private readonly mail: MailProvider,
    private readonly scheduler: SchedulerSource,
    private readonly notifications: Notifications,
  ) {}
  onApplicationBootstrap() {
    if (
      process.env.NOTIFICATIONS_WORKERS_DISABLED === "true" &&
      process.env.NODE_ENV === "test"
    )
      return;
    const tick = async () => {
      if (this.checking) return;
      this.checking = true;
      try {
        if (!this.startupComplete) {
          await this.notifications.review(day(), "ARRANQUE");
          this.startupComplete = true;
        }
        await this.deliver();
      } catch {
        this.logger.error(
          "No se pudo procesar la cola de correos o la revisión de arranque.",
        );
      } finally {
        this.checking = false;
      }
    };
    this.timer = setInterval(() => void tick(), 1000);
    void tick();
    if (process.env.SCHEDULER_SOURCE === "sqs") {
      const poll = async () => {
        try {
          await this.scheduler.poll(
            (date, origin) => this.notifications.review(date, origin),
            this.stop.signal,
          );
        } catch {
          if (!this.stop.signal.aborted)
            this.logger.warn("No se pudo procesar la cola de revisión diaria.");
        }
        if (!this.stop.signal.aborted)
          this.polling = setTimeout(() => void poll(), 1000);
      };
      void poll();
    }
  }
  onModuleDestroy() {
    clearInterval(this.timer);
    clearTimeout(this.polling);
    this.stop.abort();
  }
  async deliver(now = new Date()) {
    // Si el proceso cayó durante el envío, el proveedor pudo haber aceptado el mensaje.
    // No se reenvía un resultado incierto para evitar duplicados.
    const interrupted = await this.db.correo.findMany({
      where: { estado: "SENDING", siguiente: { lte: now } },
      include: { notificacion: true },
      take: 20,
    });
    for (const job of interrupted) {
      const n = job.notificacion;
      await this.db.$transaction(async (tx) => {
        const contact = await tx.proyeccion.findFirst({
          where: {
            id: n.destinatarioId,
            tipo: { in: ["usuario", "postulante"] },
          },
          orderBy: { tipo: "desc" },
        });
        const email = (contact?.datos as { email?: string } | undefined)?.email;
        if (!email) return;
        const result = await tx.correo.updateMany({
          where: { id: job.id, version: job.version, estado: "SENDING" },
          data: { estado: "FAILED", version: { increment: 1 } },
        });
        if (result.count)
          await this.events.publish(tx, {
            eventType: "correo.fallido.v1",
            aggregateId: n.id,
            aggregateVersion: job.version + 1,
            data: {
              notificacionId: n.id,
              postulanteId: n.postulanteId,
              destinatario: email,
              tipo: n.tipo,
              error: "Envío interrumpido con resultado desconocido",
              intentos: job.intentos,
            },
          });
      });
    }
    const candidates = await this.db.correo.findMany({
      where: { estado: "PENDING", siguiente: { lte: now } },
      include: { notificacion: true },
      take: 20,
      orderBy: { siguiente: "asc" },
    });
    for (const job of candidates) {
      const n = job.notificacion;
      const contacts = await this.db.proyeccion.findMany({
        where: {
          id: n.destinatarioId,
          tipo: { in: ["usuario", "postulante"] },
        },
      });
      const contact = contacts.find((x) => x.tipo === "usuario") ?? contacts[0];
      const email = (contact?.datos as { email?: string } | undefined)?.email;
      if (!email) {
        await this.db.correo.updateMany({
          where: { id: job.id, version: job.version, estado: "PENDING" },
          data: { siguiente: new Date(now.getTime() + 60000) },
        });
        continue;
      }
      const claimed = await this.db.correo.updateMany({
        where: { id: job.id, estado: "PENDING", version: job.version },
        data: {
          estado: "SENDING",
          intentos: { increment: 1 },
          version: { increment: 1 },
          siguiente: new Date(now.getTime() + 300000),
        },
      });
      if (!claimed.count) continue;
      let providerId: string | undefined;
      let failure: ReturnType<typeof mailFailure> | undefined;
      try {
        providerId = await this.mail.send(email, n.titulo, n.mensaje, n.id);
      } catch (error) {
        failure = mailFailure(error);
        this.logger.warn({ notificacionId: n.id, intento: job.intentos + 1, ...failure });
      }
      const tries = job.intentos + 1;
      const status = providerId ? "SENT" : tries < 3 ? "PENDING" : "FAILED";
      await this.db.$transaction(async (tx) => {
        const result = await tx.correo.updateMany({
          where: { id: job.id, estado: "SENDING", version: job.version + 1 },
          data: {
            estado: status,
            idMensajeProveedor: providerId,
            enviadoEn: providerId ? new Date() : undefined,
            version: { increment: 1 },
            siguiente: new Date(now.getTime() + 1000 * 4 ** (tries - 1)),
          },
        });
        if (!result.count || status === "PENDING") return;
        const base = {
          notificacionId: n.id,
          postulanteId: n.postulanteId,
          destinatario: email,
          tipo: n.tipo,
        };
        await this.events.publish(tx, {
          eventType: providerId ? "correo.enviado.v1" : "correo.fallido.v1",
          aggregateId: n.id,
          aggregateVersion: job.version + 2,
          data: providerId
            ? { ...base, asunto: n.titulo, proveedorMessageId: providerId }
            : {
                ...base,
                error: failure ? `${failure.code}: ${failure.message}` : "El proveedor no confirmó el envío",
                intentos: tries,
              },
        });
      });
    }
  }
}
