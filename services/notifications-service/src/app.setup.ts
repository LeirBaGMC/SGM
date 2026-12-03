import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { ProblemFilter } from './common/problem.filter';

/** Configuración común: logs JSON, validación, errores RFC 7807 y Swagger (solo fuera de producción). */
export function configureApp(app: INestApplication): void {
  app.useLogger(app.get(Logger));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new ProblemFilter());
  app.enableShutdownHooks();

  if (process.env.NODE_ENV !== 'production') {
    const service = process.env.SERVICE_NAME ?? 'notifications-service';
    const config = new DocumentBuilder()
      .setTitle(service)
      .setDescription(`Contrato vigente: contracts/openapi/${service}.yaml`)
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
  }
}
