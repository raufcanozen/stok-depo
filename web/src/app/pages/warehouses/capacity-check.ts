import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { NzModalService } from 'ng-zorro-antd/modal';
import { fetchAll } from '../../core/http/fetch-all';
import { ProductsService } from '../products/products.service';
import { WarehousesService } from './warehouses.service';

/** Bir depoya eklenecek stok miktarı */
export interface StockAddition {
  warehouseId: number;
  quantity: number;
}

/**
 * Depo kapasitesi kontrolü. Backend kapasiteyi zorunlu tutmadığı için (geçici aşımlar olabilir)
 * stoğu artıran işlemlerden önce arayüzde kontrol edilir: kapasite aşılacaksa kullanıcıya sorulur.
 * Onay penceresi (NzModalService) bileşenin NzModalModule'ünden geldiği için bu servis
 * bileşen düzeyinde verilir: providers: [CapacityCheck]
 */
@Injectable()
export class CapacityCheck {
  private readonly warehouses = inject(WarehousesService);
  private readonly products = inject(ProductsService);
  private readonly modal = inject(NzModalService);

  /**
   * Eklemeler kapasitesi tanımlı bir depoyu aşıyorsa onay ister.
   * true: devam edilebilir (aşım yok veya kullanıcı onayladı), false: vazgeçildi.
   */
  confirm(additions: StockAddition[]): Observable<boolean> {
    const byWarehouse = new Map<number, number>();
    for (const { warehouseId, quantity } of additions) {
      if (quantity > 0)
        byWarehouse.set(warehouseId, (byWarehouse.get(warehouseId) ?? 0) + quantity);
    }
    if (byWarehouse.size === 0) return of(true);

    return forkJoin(
      [...byWarehouse].map(([id, quantity]) =>
        this.usage(id).pipe(
          map(({ name, capacity, stock }) =>
            capacity !== null && stock + quantity > capacity
              ? `"${name}": ${format(stock + quantity)} / ${format(capacity)} adet`
              : null,
          ),
        ),
      ),
    ).pipe(
      switchMap((lines) => {
        const over = lines.filter((line): line is string => line !== null);
        return over.length === 0 ? of(true) : this.ask(over);
      }),
      // Kontrol yapılamazsa (ör. bağlantı hatası) işlem engellenmez; kayıt yine backend'de doğrulanır
      catchError(() => of(true)),
    );
  }

  /** Ürünün stoğu değişecekse (giriş veya sayım) deposunun kapasitesini kontrol eder */
  confirmForProduct(
    productId: number,
    newStock: (currentStock: number) => number,
  ): Observable<boolean> {
    return this.products.get(productId).pipe(
      switchMap((p) =>
        this.confirm([{ warehouseId: p.warehouseId, quantity: newStock(p.stock) - p.stock }]),
      ),
      catchError(() => of(true)),
    );
  }

  /** Sipariş teslim alınırken: kalemlerin ürünlerinin depolarını kontrol eder */
  confirmForItems(items: { productId: number; quantity: number }[]): Observable<boolean> {
    if (items.length === 0) return of(true);
    return forkJoin(items.map((i) => this.products.get(i.productId))).pipe(
      switchMap((products) =>
        this.confirm(
          products.map((p, k) => ({ warehouseId: p.warehouseId, quantity: items[k].quantity })),
        ),
      ),
      catchError(() => of(true)),
    );
  }

  /** Depo kapasitesi mevcut stoğun altına düşürülüyorsa onay ister */
  confirmNewCapacity(warehouseId: number, capacity: number | null): Observable<boolean> {
    if (capacity === null) return of(true);
    return this.usage(warehouseId).pipe(
      switchMap(({ name, stock }) =>
        stock > capacity
          ? this.ask([
              `"${name}": mevcut stok ${format(stock)} adet, yeni kapasite ${format(capacity)} adet`,
            ])
          : of(true),
      ),
      catchError(() => of(true)),
    );
  }

  /** Deponun adı, kapasitesi ve içindeki toplam stok */
  private usage(warehouseId: number) {
    return forkJoin([
      this.warehouses.get(warehouseId),
      fetchAll((page, limit) => this.products.list({ page, limit, warehouseId })),
    ]).pipe(
      map(([w, products]) => ({
        name: w.name,
        capacity: w.capacity,
        stock: products.reduce((sum, p) => sum + p.stock, 0),
      })),
    );
  }

  private ask(lines: string[]): Observable<boolean> {
    return new Observable<boolean>((subscriber) => {
      const ref = this.modal.confirm({
        nzTitle: 'Depo kapasitesi aşılacak',
        nzContent: `${lines.join('; ')}. Yine de devam edilsin mi?`,
        nzOkText: 'Devam et',
        nzCancelText: 'Vazgeç',
        nzOnOk: () => {
          subscriber.next(true);
          subscriber.complete();
        },
        nzOnCancel: () => {
          subscriber.next(false);
          subscriber.complete();
        },
      });
      // Pencere başka bir yolla kapanırsa (ör. Esc) vazgeçilmiş sayılır
      const closed = ref.afterClose.subscribe(() => {
        subscriber.next(false);
        subscriber.complete();
      });
      return () => closed.unsubscribe();
    });
  }
}

function format(value: number): string {
  return value.toLocaleString('tr-TR');
}
