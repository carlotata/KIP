import { Controller, Get, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Controller('health')
export class HealthController {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  @Get()
  public async check() {
    let database: 'connected' | 'unconfigured' | 'error' = 'unconfigured';
    if (this.prisma) {
      try {
        await this.prisma.ping();
        database = 'connected';
      } catch {
        database = 'error';
      }
    }

    return {
      status: database === 'error' ? 'degraded' : 'ok',
      service: 'kip-api',
      product: 'KIP — Knowledgeable Intelligent Pathfinder',
      database,
      timestamp: new Date().toISOString(),
    };
  }
}
