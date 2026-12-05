import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  // Global prefix
  const prefix = configService.get<string>('API_PREFIX', 'api/v1');
  app.setGlobalPrefix(prefix);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // CORS
  const corsConfig = configService.get<string>('CORS_ORIGINS') || configService.get<string>('CORS_ORIGIN', 'http://localhost:3000');
  let allowedOrigins: string | string[] = corsConfig;
  try {
    if (typeof corsConfig === 'string' && corsConfig.trim().startsWith('[')) {
      allowedOrigins = JSON.parse(corsConfig);
    }
  } catch {
    allowedOrigins = corsConfig;
  }

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  const port = configService.get<number>('PORT') || configService.get<number>('API_PORT', 3001);
  await app.listen(port, '0.0.0.0');
  logger.log(`🚀 API server running on http://localhost:${port}/${prefix}`);
}

bootstrap();
