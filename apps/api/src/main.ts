import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';

export async function createConfiguredApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  app.use(helmet());
  app.useBodyParser('json', { limit: '1mb' });

  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:8081,https://carlotata.github.io')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins.includes('*') ? true : allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });

  app.setGlobalPrefix(process.env.API_PREFIX || 'api/v1');
  return app;
}

async function bootstrap() {
  const app = await createConfiguredApp();
  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
  console.log(`KIP optional API listening on port ${port}`);
}

void bootstrap();
