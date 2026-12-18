import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service.js';

/** Önbelleğe alınan listeler; her biri ayrı ayrı geçersiz kılınır */
export type CacheNamespace = 'categories' | 'warehouses' | 'suppliers';

const TTL_SECONDS = 60;


@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(private readonly redis: RedisService) {}

  /** Önbellekte varsa onu döndürür; yoksa `load` ile veritabanından okur ve önbelleğe yazar */
  async getOrLoad<T>(
    namespace: CacheNamespace,
    params: object,
    load: () => Promise<T>,
  ): Promise<T> {
    const client = this.redis.client;
    if (!client) return load();

    let key: string;
    try {
      const version = (await client.get(versionKey(namespace))) ?? '0';
      key = `cache:${namespace}:v${version}:${JSON.stringify(params)}`;
      const cached = await client.get(key);
      if (cached !== null) return JSON.parse(cached) as T;
    } catch {
      return load();
    }

    const value = await load();
    // Yazma hatası isteği etkilemesin
    client
      .set(key, JSON.stringify(value), 'EX', TTL_SECONDS)
      .catch(() => undefined);
    return value;
  }

  /** Bu listelerin önbelleğini geçersiz kılar (kayıt eklenince, değişince veya silinince) */
  async invalidate(...namespaces: CacheNamespace[]): Promise<void> {
    const client = this.redis.client;
    if (!client) return;
    try {
      await Promise.all(
        namespaces.map((namespace) => client.incr(versionKey(namespace))),
      );
    } catch (error) {
      this.logger.warn(
        `Önbellek temizlenemedi (${namespaces.join(', ')}); en geç ${TTL_SECONDS} sn içinde yenilenecek: ${(error as Error).message}`,
      );
    }
  }
}

function versionKey(namespace: CacheNamespace): string {
  return `cache:${namespace}:version`;
}