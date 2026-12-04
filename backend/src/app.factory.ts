import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ResetService } from './reset/reset.service.js';

export async function createApp(): Promise<INestApplication> {
  // The adapter is passed explicitly (Nest would otherwise load it by name at runtime) so that
  // Vercel's file tracing sees the import and ships the package with the function.
  const app = await NestFactory.create(AppModule, new ExpressAdapter());
  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.FRONTEND_URL ?? 'http://localhost:5173' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  const reset = app.get(ResetService);
  app.use((_req: unknown, _res: unknown, next: (error?: unknown) => void) => {
    reset.check().then(() => next(), next);
  });
  return app;
}
