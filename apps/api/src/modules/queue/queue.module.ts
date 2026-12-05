import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>('REDIS_URL');
        if (redisUrl) {
          try {
            const parsed = new URL(redisUrl);
            return {
              connection: {
                host: parsed.hostname || 'localhost',
                port: parseInt(parsed.port || '6379', 10),
                password: parsed.password || undefined,
                db: parsed.pathname ? parseInt(parsed.pathname.replace('/', '') || '0', 10) : 0,
              },
            };
          } catch {
            // fallback if URL parsing fails
          }
        }
        return {
          connection: {
            host: configService.get<string>('REDIS_HOST', 'localhost'),
            port: configService.get<number>('REDIS_PORT', 6379),
          },
        };
      },
      inject: [ConfigService],
    }),
    // Register queues used across the application
    BullModule.registerQueue(
      { name: 'whatsapp-outbound' },
      { name: 'lead-processing' },
      { name: 'ai-conversation' },
      { name: 'visit-reminders' },
      { name: 'followup-queue' },
      { name: 'billing' },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
