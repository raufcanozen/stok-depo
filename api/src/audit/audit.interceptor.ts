import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { Observable, tap } from 'rxjs';
import type { RequestWithId } from '../common/middleware/request-logger.middleware.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Veriyi değiştiren HTTP metotları */
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Denetim kaydına yazılmayacak gövde alanları (şifre ve token asla saklanmaz) */
const SECRET_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'refreshToken',
  'accessToken',
]);

/** Gövdeden gizli alanları (iç içe nesnelerde de) çıkarır */
function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SECRET_KEYS.has(key))
        .map(([key, v]) => [key, sanitize(v)]),
    );
  }
  return value;
}

/**
 * Denetim kaydı: veriyi değiştiren ve BAŞARILI olan her isteği audit_logs tablosuna yazar.
 * Giriş/çıkış istekleri (/api/auth/...) kaydedilmez; onlar kimin ne yaptığını değil
 * oturumu ilgilendirir. Kayıt yanıt gönderildikten sonra yazılır; yazılamazsa istek
 * etkilenmez, yalnızca log'a hata düşer.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<RequestWithId>();
    if (!MUTATING.has(req.method) || req.path.startsWith('/api/auth/')) {
      return next.handle();
    }

    return next.handle().pipe(
      tap((result: unknown) => {
        const res = context.switchToHttp().getResponse<Response>();
        // /api/products/5/stock/increase → products
        const entity = req.path.split('/')[2] ?? 'unknown';
        // Yeni kayıtta id URL'de yok, yanıttan alınır (ör. POST /api/products)
        const idFromBody = (result as { id?: unknown } | undefined)?.id;
        const rawId = req.params?.id ?? idFromBody;
        const entityId = Number.isInteger(Number(rawId)) ? Number(rawId) : null;
        const body = req.body && Object.keys(req.body).length > 0 ? sanitize(req.body) : undefined;

        this.prisma.auditLog
          .create({
            data: {
              userId: req.user?.sub ?? null,
              requestId: req.requestId ?? 'unknown',
              method: req.method,
              path: req.originalUrl.slice(0, 255),
              entity,
              entityId,
              statusCode: res.statusCode,
              body: body as Prisma.InputJsonValue | undefined,
              ip: req.ip ?? null,
            },
          })
          .catch((err: unknown) => this.logger.error(`Denetim kaydı yazılamadı: ${String(err)}`));
      }),
    );
  }
}