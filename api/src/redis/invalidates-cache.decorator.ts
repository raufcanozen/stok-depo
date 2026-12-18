import {
  applyDecorators,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  SetMetadata,
  UseInterceptors,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { mergeMap, Observable } from 'rxjs';
import { CacheNamespace, CacheService } from './cache.service.js';

const INVALIDATES_CACHE = 'invalidatesCache';

export const InvalidatesCache = (...namespaces: CacheNamespace[]) =>
  applyDecorators(
    SetMetadata(INVALIDATES_CACHE, namespaces),
    UseInterceptors(CacheInvalidationInterceptor),
  );

@Injectable()
export class CacheInvalidationInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly cache: CacheService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const namespaces =
      this.reflector.get<CacheNamespace[]>(
        INVALIDATES_CACHE,
        context.getHandler(),
      ) ?? [];
    return next.handle().pipe(
      mergeMap(async (data: unknown) => {
        await this.cache.invalidate(...namespaces);
        return data;
      }),
    );
  }
}