import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Subject, catchError, debounceTime, switchMap } from 'rxjs';
import { Product } from '../../pages/products/product.models';
import { ProductsService } from '../../pages/products/products.service';

const REFRESH_INTERVAL_MS = 60_000;

/** Panelde gösterilen ürün sayısı (en düşük stoklular) */
const PREVIEW_LIMIT = 5;

@Injectable({ providedIn: 'root' })
export class LowStockService {
  private readonly products = inject(ProductsService);

  /** Kritik stoktaki ürün sayısı (ilk yanıt gelene kadar null) */
  readonly count = signal<number | null>(null);
  /** Stoğu en düşük ilk birkaç ürün */
  readonly items = signal<Product[]>([]);

  private readonly refresh$ = new Subject<void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  constructor() {
    this.refresh$
      .pipe(
        // Arka arkaya gelen istekleri tek yenilemede birleştir
        debounceTime(300),
        switchMap(() =>
          this.products
            .list({ page: 1, limit: PREVIEW_LIMIT, lowStock: true, sortBy: 'stock', order: 'asc' })
            // Hata olursa son bilinen değer kalır; bir sonraki yenilemede tekrar denenir
            .pipe(catchError(() => EMPTY)),
        ),
      )
      .subscribe((res) => {
        this.count.set(res.meta.total);
        this.items.set(res.data);
      });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.refresh();
    this.timer = setInterval(() => {
      // Sekme arka plandayken boşuna istek atma
      if (!document.hidden) this.refresh();
    }, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop(): void {
    this.running = false;
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.count.set(null);
    this.items.set([]);
  }

  /** Giriş yapılmışsa sayıyı ve listeyi yeniden yükler */
  refresh(): void {
    if (this.running) this.refresh$.next();
  }

  /** Sekmeye geri dönülünce hemen yenile */
  private readonly onVisible = (): void => {
    if (!document.hidden) this.refresh();
  };
}
