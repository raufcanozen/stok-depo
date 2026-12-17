import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/** Bağlantı havuzu varsayılanları (ortam değişkeniyle değiştirilebilir, bkz. docs/08-performance.md) */
const POOL_DEFAULTS = {
  /** Havuzdaki en fazla bağlantı sayısı */
  DB_POOL_MAX: 10,
  /** Boş bağlantı kalmadığında bir isteğin bekleyebileceği en uzun süre */
  DB_POOL_TIMEOUT_MS: 10_000,
  /** Tek bir SQL sorgusunun çalışabileceği en uzun süre; aşılırsa PostgreSQL sorguyu iptal eder */
  DB_STATEMENT_TIMEOUT_MS: 30_000,
};

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    const setting = (key: keyof typeof POOL_DEFAULTS) =>
      Number(config.get<string>(key) ?? POOL_DEFAULTS[key]);

    const adapter = new PrismaPg({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      max: setting('DB_POOL_MAX'),
      connectionTimeoutMillis: setting('DB_POOL_TIMEOUT_MS'),
      // Kullanılmayan bağlantılar 30 sn sonra kapatılır; trafik azalınca veritabanı rahatlar
      idleTimeoutMillis: 30_000,
      statement_timeout: setting('DB_STATEMENT_TIMEOUT_MS'),
    });
    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}