import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  addToOutbox, createEvent, EventHandler, NewEvent, OutboxRelay, RabbitBus, SqlExecutor, TransactionalDb,
} from '@sgm/events';
import { PrismaService } from '../prisma/prisma.service';

export const SERVICE_NAME = process.env.SERVICE_NAME ?? 'followup-service';

/**
 * Publicar: llama a `publish(tx, ...)` DENTRO de la misma transacción de Prisma que cambia los datos.
 * Consumir: llama a `subscribe(...)` en el onModuleInit de tu módulo.
 */
@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private readonly db: TransactionalDb;
  private relay?: OutboxRelay;

  constructor(prisma: PrismaService, private readonly bus: RabbitBus) {
    this.db = prisma as unknown as TransactionalDb;
  }

  onModuleInit(): void {
    this.relay = new OutboxRelay(this.db, this.bus);
    this.relay.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.relay?.stop();
    await this.bus.close();
  }

  async publish<T>(tx: SqlExecutor, event: Omit<NewEvent<T>, 'producer'>): Promise<void> {
    await addToOutbox(tx, createEvent({ ...event, producer: SERVICE_NAME }));
  }

  async subscribe(proposito: string, routingKeys: string[], handler: EventHandler): Promise<void> {
    if (typeof this.bus.subscribe !== "function" && process.env.NODE_ENV === "test") return;
    await this.bus.subscribe({ queue: `${SERVICE_NAME}.${proposito}`, routingKeys, db: this.db, handler });
  }

  isConnected(): boolean {
    return this.bus.isConnected();
  }
}
