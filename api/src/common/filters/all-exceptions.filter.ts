import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';
import type { RequestWithId } from '../middleware/request-logger.middleware.js';
import { translateFrameworkMessage } from './framework-messages.js';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
}

type ResolvedError = Pick<ErrorBody, 'statusCode' | 'error' | 'message'>;

interface DbErrorCause {
  /** Bağlantı hatalarında: DatabaseNotReachable, SocketTimeout, TooManyConnections... */
  kind?: string;
  originalCode?: string;
  originalMessage?: string;
  table?: string;
  constraint?: { index?: string; fields?: string[] };
}

/** Prisma'nın bağlantı hatası kodları: P1001 ulaşılamıyor, P1002 zaman aşımı, P1008 işlem zaman aşımı, P1017 bağlantı koptu */
const DB_CONNECTION_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017']);
const DB_CONNECTION_KINDS = new Set([
  'DatabaseNotReachable',
  'SocketTimeout',
  'TooManyConnections',
  'ConnectionClosed',
]);

const POOL_TIMEOUT_MESSAGES = new Set([
  'timeout exceeded when trying to connect',
  'Connection terminated due to connection timeout',
]);

const DATABASE_UNAVAILABLE: ResolvedError = {
  statusCode: HttpStatus.SERVICE_UNAVAILABLE,
  error: 'Service Unavailable',
  message: 'Veritabanına şu an ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();

    const { statusCode, error, message } = this.resolve(exception);

    // 5xx'ler beklenmeyen veya altyapı kaynaklı hatalardır: ayrıntıyı sunucu loguna yaz.
    // İstek kimliği, aynı isteğin log satırı ve X-Request-Id başlığıyla eşleştirmeyi sağlar.
    if (statusCode >= 500) {
      const requestId = request.requestId?.slice(0, 8) ?? '-';
      this.logger.error(
        `[${requestId}] ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ErrorBody = {
      statusCode,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
    };

    response.status(statusCode).json(body);
  }

  private resolve(exception: unknown): ResolvedError {
    // 1) NestJS hataları: NotFoundException, BadRequestException, ValidationPipe hataları...
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const res = exception.getResponse();
      const { message, error } =
        typeof res === 'string'
          ? { message: res, error: undefined }
          : (res as { message?: string | string[]; error?: string });
      return {
        statusCode,
        // "error" her zaman durumun adıdır (ör. "Too Many Requests"), sınıf adı değil
        error: error ?? STATUS_CODES[statusCode] ?? exception.name,
        message: translateFrameworkMessage(statusCode, message ?? exception.message),
      };
    }

    // 2) Veritabanı hataları
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const resolved = this.resolvePrisma(exception);
      if (resolved) return resolved;
    }
    if (exception instanceof Prisma.PrismaClientInitializationError) {
      return DATABASE_UNAVAILABLE;
    }

    if (exception instanceof Error && POOL_TIMEOUT_MESSAGES.has(exception.message)) {
      return DATABASE_UNAVAILABLE;
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Beklenmeyen bir sunucu hatası oluştu',
    };
  }

  private resolvePrisma(e: Prisma.PrismaClientKnownRequestError): ResolvedError | null {
    const cause = (e.meta as { driverAdapterError?: { cause?: DbErrorCause } } | undefined)
      ?.driverAdapterError?.cause;

    // Veritabanına ulaşılamıyor (kapalı, ağ sorunu, bağlantı sınırı dolu): kodda hata yok,
    // altyapı geçici olarak hizmet veremiyor → 503
    if (DB_CONNECTION_CODES.has(e.code) || (cause?.kind && DB_CONNECTION_KINDS.has(cause.kind))) {
      return DATABASE_UNAVAILABLE;
    }

    // Aynı anda yapılan iki işlem çakıştı (transaction çakışması veya kilitlenme): tekrar denenebilir
    if (e.code === 'P2034' || cause?.originalCode === '40001' || cause?.originalCode === '40P01') {
      return {
        statusCode: HttpStatus.CONFLICT,
        error: 'Conflict',
        message: 'İşlem aynı anda yapılan başka bir işlemle çakıştı. Lütfen tekrar deneyin.',
      };
    }

        // Sorgu DB_STATEMENT_TIMEOUT_MS süresini aştı ve PostgreSQL tarafından iptal edildi
    if (cause?.originalCode === '57014') {
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'Service Unavailable',
        message: 'İşlem çok uzun sürdüğü için durduruldu. Lütfen biraz sonra tekrar deneyin.',
      };
    }
    if (e.code === 'P2025') {
      return { statusCode: HttpStatus.NOT_FOUND, error: 'Not Found', message: 'Kayıt bulunamadı' };
    }

    
    switch (cause?.originalCode) {
      case '23505':
        return {
          statusCode: HttpStatus.CONFLICT,
          error: 'Conflict',
          message: `Bu değer zaten kullanılıyor: ${this.uniqueField(cause)}`,
        };
      case '23503': // foreign key ihlali
        // a) Olmayan bir kayda bağlanmaya çalışmak: ör. categoryId=999 ile ürün eklemek
        if (cause.originalMessage?.startsWith('insert or update')) {
          return {
            statusCode: HttpStatus.BAD_REQUEST,
            error: 'Bad Request',
            message: `Geçersiz ${this.foreignKeyField(cause)}: bu id ile kayıt bulunamadı`,
          };
        }
        // Bağlı kayıtları olan bir kaydı silmek: ör. ürünü olan kategoriyi silmek
        return {
          statusCode: HttpStatus.CONFLICT,
          error: 'Conflict',
          message: 'Bu kayda bağlı başka kayıtlar olduğu için işlem yapılamaz',
        };
      case '23514': // CHECK ihlali: ör. negatif stok
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          error: 'Bad Request',
          message: 'Veri kurallarına aykırı bir değer gönderildi (ör. negatif stok veya fiyat)',
        };
    }
    return null;
  }

  private uniqueField(cause: DbErrorCause): string {
    if (cause.constraint?.fields?.length) return cause.constraint.fields.join(', ');
    const index = cause.constraint?.index;
    if (!index) return 'benzersiz alan';
    return index
      .replace(new RegExp(`^${cause.table ?? ''}_`), '')
      .replace(/_key$/, '')
      .replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()); // tax_number → taxNumber
  }

  private foreignKeyField(cause: DbErrorCause): string {
    const table = /on table "([^"]+)"/.exec(cause.originalMessage ?? '')?.[1];
    const index = cause.constraint?.index;
    if (!table || !index) return 'ilişki alanı';
    return index
      .replace(new RegExp(`^${table}_`), '')
      .replace(/_fkey$/, '')
      .replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()); // category_id → categoryId
  }
}