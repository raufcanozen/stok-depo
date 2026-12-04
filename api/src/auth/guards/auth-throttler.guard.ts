import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerRequest } from '@nestjs/throttler';
import type { Request } from 'express';

@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    // Genel IP sınırı ("default") global guard'da zaten sayılıyor
    if (props.throttler.name !== 'auth') return Promise.resolve(true);
    return super.handleRequest(props);
  }

  protected override async getTracker(req: Request): Promise<string> {
    const email: unknown = req.body?.email;
    const ip = req.ip ?? 'unknown';
    return typeof email === 'string' ? `${ip}:${email.trim().toLowerCase()}` : ip;
  }

  protected override getErrorMessage(_context: ExecutionContext): Promise<string> {
    return Promise.resolve('Çok fazla deneme yaptınız. Lütfen bir dakika sonra tekrar deneyin.');
  }
}