import { Global, Module } from '@nestjs/common';
import { RabbitBus } from '@sgm/events';
import { EventsService, SERVICE_NAME } from './events.service';

@Global()
@Module({
  providers: [
    { provide: RabbitBus, useFactory: () => new RabbitBus(process.env.RABBITMQ_URL ?? 'amqp://localhost', SERVICE_NAME) },
    EventsService,
  ],
  exports: [EventsService],
})
export class EventsModule {}
