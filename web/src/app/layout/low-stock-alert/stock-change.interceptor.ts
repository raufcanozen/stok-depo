import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { LowStockService } from './low-stock.service';

const STOCK_URLS = ['/api/products', '/api/stock-movements', '/api/purchase-orders'];

export const stockChangeInterceptor: HttpInterceptorFn = (req, next) => {
  const changesStock = req.method !== 'GET' && STOCK_URLS.some((url) => req.url.startsWith(url));
  if (!changesStock) {
    return next(req);
  }

  const lowStock = inject(LowStockService);
  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) lowStock.refresh();
    }),
  );
};
