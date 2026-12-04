import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerRequest } from '@nestjs/throttler';

/**
 * Global istek sınırı: her endpoint'te IP başına dakikada THROTTLE_LIMIT istek.
 * Yalnızca "default" sınırını uygular; giriş denemeleri "auth" sınırıyla
 * AuthThrottlerGuard'da ayrıca sayılır.
 */
@Injectable()
export class ApiThrottlerGuard extends ThrottlerGuard {
  protected override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    if (props.throttler.name !== 'default') return Promise.resolve(true);
    return super.handleRequest(props);
  }

  protected override getErrorMessage(_context: ExecutionContext): Promise<string> {
    return Promise.resolve('Çok fazla istek gönderdiniz. Lütfen biraz sonra tekrar deneyin.');
  }
}