import { NotificationsModule } from "./domain/module";
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from '@sgm/auth';
import { PrismaModule } from './prisma/prisma.module';
import { EventsModule } from './events/events.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        redact: ['req.headers.authorization', 'req.headers["x-internal-token"]', 'req.headers.cookie'],
        autoLogging: { ignore: (req) => req.url === '/health' },
      },
    }),
    AuthModule.forRoot(),
    PrismaModule,
    EventsModule,
    NotificationsModule,
    // Aquí se agregan los módulos del dominio (por ejemplo ProgramasModule).
  ],
  controllers: [HealthController],
})
export class AppModule {}
