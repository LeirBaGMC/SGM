import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '@sgm/auth';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from '../events/events.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly events: EventsService) {}

  @Public()
  @Get()
  async check(): Promise<{ status: string; db: string; rabbit: string }> {
    const db = await this.prisma.$queryRawUnsafe('SELECT 1').then(() => 'ok', () => 'error');
    const rabbit = this.events.isConnected() ? 'ok' : 'error';
    if (db !== 'ok' || rabbit !== 'ok') throw new ServiceUnavailableException({ detail: `db=${db} rabbit=${rabbit}` });
    return { status: 'ok', db, rabbit };
  }
}
