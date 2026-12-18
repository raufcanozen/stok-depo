import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis | null;
  private available = false;
  private warned = false;

  constructor(config: ConfigService) {
    const url = config.get<string>('REDIS_URL');
    if (!url) {
      this.client = null;
      return;
    }

    this.client = new Redis(url, {
      // Bağlantı yokken komutları kuyrukta bekletme, hemen hata ver: istek takılıp kalmasın
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
    });

    // Her yeniden bağlanma denemesinde log yazmamak için yalnızca durum değişince yaz
    this.client.on('ready', () => {
      if (!this.available) this.logger.log('Redis bağlantısı hazır');
      this.available = true;
    });
    this.client.on('error', (error: Error) => {
      if (this.available || !this.warned) {
        this.logger.warn(
          `Redis'e ulaşılamıyor, bellek kullanılıyor: ${error.message}`,
        );
        this.warned = true;
      }
      this.available = false;
    });
  }

  async onModuleDestroy() {
    await this.client?.quit().catch(() => undefined);
  }
}