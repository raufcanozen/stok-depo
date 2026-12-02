import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * Giriş/kayıt/token yenileme için deneme sınırı.
 * Sayaç "IP + e-posta" başına tutulur: aynı ofisten (aynı IP) giriş yapan farklı
 * kullanıcılar birbirinin hakkını tüketmez, ama tek bir hesaba art arda şifre
 * denemesi engellenir. E-posta olmayan isteklerde (token yenileme) yalnızca IP.
 */
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Request): Promise<string> {
    const email: unknown = req.body?.email;
    const ip = req.ip ?? 'unknown';
    return typeof email === 'string' ? `${ip}:${email.trim().toLowerCase()}` : ip;
  }
}