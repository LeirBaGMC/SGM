import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import { AuthModule } from "@sgm/auth";
import { PrismaModule } from "./prisma/prisma.module";
import { EventsModule } from "./events/events.module";
import { HealthController } from "./health/health.controller";
import { AcademicModule } from "./domain/academic.module";

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? "info",
        serializers: {
          req: (req) => ({ ...req, url: req.url?.split("?", 1)[0] }),
        },
        redact: [
          "req.query",
          "req.headers.referer",
          "req.headers.authorization",
          'req.headers["x-internal-token"]',
          "req.headers.cookie",
        ],
        autoLogging: { ignore: (req) => req.url === "/health" },
      },
    }),
    AuthModule.forRoot(),
    PrismaModule,
    EventsModule,
    AcademicModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
