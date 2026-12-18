import { Logger } from '@nestjs/common';
import { ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Redis } from 'ioredis';

type ThrottlerStorageRecord = Awaited<
  ReturnType<ThrottlerStorage['increment']>
>;

/**
 * Sayacı artırıp sınırı tek adımda (atomik) kontrol eden Redis betiği.
 * KEYS[1]: istek sayacı, KEYS[2]: engel anahtarı
 * ARGV: süre (ms), sınır, engel süresi (ms)
 * Dönüş: { istek sayısı, sayacın kalan süresi (ms), engelli mi (0/1), engelin kalan süresi (ms) }
 */
const INCREMENT_SCRIPT = `
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local block = tonumber(ARGV[3])

local blockLeft = redis.call('PTTL', KEYS[2])
if blockLeft > 0 then
  return { limit + 1, redis.call('PTTL', KEYS[1]), 1, blockLeft }
end

local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ttl)
end
local ttlLeft = redis.call('PTTL', KEYS[1])

if hits > limit then
  redis.call('SET', KEYS[2], '1', 'PX', block)
  return { hits, ttlLeft, 1, block }
end
return { hits, ttlLeft, 0, 0 }
`;

export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly fallback = new ThrottlerStorageService();
  /** Redis kapalıyken her istekte log yazmamak için */
  private usingFallback = false;

  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    try {
      const [totalHits, ttlLeft, isBlocked, blockLeft] = (await this.redis.eval(
        INCREMENT_SCRIPT,
        2,
        `throttle:${throttlerName}:${key}`,
        `throttle:${throttlerName}:${key}:blocked`,
        ttl,
        limit,
        blockDuration || ttl,
      )) as [number, number, number, number];
      this.usingFallback = false;

      return {
        totalHits,
        timeToExpire: Math.ceil(Math.max(ttlLeft, 0) / 1000),
        isBlocked: isBlocked === 1,
        timeToBlockExpire: Math.ceil(blockLeft / 1000),
      };
    } catch (error) {
      if (!this.usingFallback) {
        this.logger.warn(
          `İstek sayacı Redis'e yazılamadı, bellek kullanılıyor: ${(error as Error).message}`,
        );
        this.usingFallback = true;
      }
      return this.fallback.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    }
  }
}