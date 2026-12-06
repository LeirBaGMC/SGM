import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";

/** Código de negocio opcional: throw new ConflictException({ code: 'PERFIL_INCOMPLETO', detail: '...' }). */
interface BusinessError {
  code?: string;
  detail?: string;
  message?: string | string[];
}

/** Todas las respuestas de error en formato application/problem+json (RFC 7807). */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger("ProblemFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let title = "Error interno";
    let detail: string | undefined =
      "Ocurrió un error inesperado. Intenta de nuevo.";
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      title = exception.name.replace(/Exception$/, "") || "Error";
      if (typeof body === "string") {
        detail = body;
      } else {
        const b = body as BusinessError;
        code = b.code;
        detail =
          b.detail ??
          (Array.isArray(b.message) ? b.message.join("; ") : b.message);
      }
    } else {
      this.logger.error(exception);
    }

    res
      .status(status)
      .type("application/problem+json")
      .json({
        type: "about:blank",
        title,
        status,
        detail,
        instance: req.url,
        code:
          code ??
          (
            {
              400: "PETICION_INVALIDA",
              401: "NO_AUTENTICADO",
              403: "ACCESO_DENEGADO",
              404: "NO_ENCONTRADO",
              409: "CONFLICTO",
              413: "ARCHIVO_DEMASIADO_GRANDE",
              422: "REGLA_INCUMPLIDA",
            } as Record<number, string>
          )[status] ??
          "ERROR_INTERNO",
      });
  }
}
