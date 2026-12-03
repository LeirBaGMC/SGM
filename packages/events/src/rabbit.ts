import amqp, { AmqpConnectionManager, ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { EventEnvelope } from './envelope';
import { Publisher } from './outbox';
import { EventHandler, ProcessOptions, processWithInbox } from './inbox';
import { TransactionalDb } from './db';

export const EVENTS_EXCHANGE = 'cursos.events';
export const DEAD_LETTER_EXCHANGE = 'cursos.dlx';

/**
 * Conexión a RabbitMQ que se reconecta sola. Exchanges y colas duraderos,
 * mensajes persistentes y publisher confirms.
 */
export class RabbitBus implements Publisher {
  private readonly connection: AmqpConnectionManager;
  private readonly publishChannel: ChannelWrapper;
  private readonly consumers: ChannelWrapper[] = [];

  constructor(url: string, private readonly producer: string) {
    this.connection = amqp.connect([url], { heartbeatIntervalInSeconds: 15 });
    this.publishChannel = this.connection.createChannel({
      json: false,
      confirm: true,
      setup: (channel: ConfirmChannel) => assertExchanges(channel),
    });
  }

  async publish(routingKey: string, event: EventEnvelope): Promise<void> {
    await this.publishChannel.publish(EVENTS_EXCHANGE, routingKey, Buffer.from(JSON.stringify(event)), {
      persistent: true,
      contentType: 'application/json',
      messageId: event.eventId,
      correlationId: event.correlationId,
      type: event.eventType,
      appId: this.producer,
      timestamp: Math.floor(Date.parse(event.occurredAt) / 1000),
    });
  }

  /**
   * Suscribe una cola `<servicio>.<propósito>` a los eventos indicados.
   * ACK manual solo después de que la transacción se confirmó.
   */
  async subscribe(params: {
    queue: string;
    routingKeys: string[];
    db: TransactionalDb;
    handler: EventHandler;
    prefetch?: number;
    processOptions?: ProcessOptions;
  }): Promise<void> {
    const { queue, routingKeys, db, handler } = params;
    const dlq = `${queue}.dlq`;
    const wrapper = this.connection.createChannel({
      json: false,
      setup: async (channel: ConfirmChannel) => {
        await assertExchanges(channel);
        await channel.assertQueue(dlq, { durable: true });
        await channel.bindQueue(dlq, DEAD_LETTER_EXCHANGE, dlq);
        await channel.assertQueue(queue, {
          durable: true,
          arguments: { 'x-dead-letter-exchange': DEAD_LETTER_EXCHANGE, 'x-dead-letter-routing-key': dlq },
        });
        for (const key of routingKeys) await channel.bindQueue(queue, EVENTS_EXCHANGE, key);
        await channel.prefetch(params.prefetch ?? 10);
        await channel.consume(
          queue,
          (msg: ConsumeMessage | null) => {
            if (!msg) return;
            void processWithInbox(msg.content, db, handler, params.processOptions).then(
              (result) => (result === 'dead-letter' ? channel.nack(msg, false, false) : channel.ack(msg)),
              () => channel.nack(msg, false, false),
            );
          },
          { noAck: false },
        );
      },
    });
    this.consumers.push(wrapper);
    await wrapper.waitForConnect();
  }

  async waitForConnect(): Promise<void> {
    await this.publishChannel.waitForConnect();
  }

  isConnected(): boolean {
    return this.connection.isConnected();
  }

  async close(): Promise<void> {
    await Promise.all(this.consumers.map((c) => c.close()));
    await this.publishChannel.close();
    await this.connection.close();
  }
}

async function assertExchanges(channel: ConfirmChannel): Promise<void> {
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
  await channel.assertExchange(DEAD_LETTER_EXCHANGE, 'topic', { durable: true });
}
