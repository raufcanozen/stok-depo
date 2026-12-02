import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { JwtPayload } from '../../auth/auth.types.js';

const logger = new Logger('HTTP');

export interface RequestWithId extends Request {
  requestId?: string;
  user?: JwtPayload;
}

/**
 * Her isteğe bir kimlik (request id) verir ve yanıt bitince tek satır log yazar:
 *   [a1b2c3d4] POST /api/products 201 34ms user=1
 * Aynı kimlik X-Request-Id yanıt başlığında ve denetim kaydında da bulunur;
 * kullanıcı bir hata bildirdiğinde ilgili log satırı bu kimlikle bulunur.
 */
export function requestLogger(req: RequestWithId, res: Response, next: NextFunction): void {
  const requestId = randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const start = Date.now();
  res.on('finish', () => {
    // Testlerde log kalabalığı olmasın (Vitest NODE_ENV=test ayarlar)
    if (process.env.NODE_ENV === 'test') return;

    const line = `[${requestId.slice(0, 8)}] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms user=${req.user?.sub ?? '-'}`;
    if (res.statusCode >= 500) logger.error(line);
    else if (res.statusCode >= 400) logger.warn(line);
    else logger.log(line);
  });

  next();
}