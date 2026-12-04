import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { startOfDay } from '../../core/format/date';
import { fetchAll } from '../../core/http/fetch-all';
import { Product } from '../products/product.models';
import { ProductsService } from '../products/products.service';
import { PurchaseOrder } from '../purchase-orders/purchase-order.models';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import { StockMovement } from '../stock-movements/stock-movement.models';
import { StockMovementsService } from '../stock-movements/stock-movements.service';
import { DayTotal } from './movement-chart';

/** Üstteki sayılar ve listeler */
export interface DashboardSummary {
  productCount: number;
  lowStockCount: number;
  pendingOrderCount: number;
  approvedOrderCount: number;
  todayMovementCount: number;
  /** Kritik stoktaki ürünler, stoğu en az olan önce */
  lowStock: Product[];
  /** Önce teslim bekleyen, sonra onay bekleyen siparişler */
  openOrders: PurchaseOrder[];
  recentMovements: StockMovement[];
}

/** Bir deponun stok değeri */
export interface WarehouseValue {
  name: string;
  value: number;
}

/** Tüm kayıtlar üzerinden hesaplanan toplamlar */
export interface DashboardTrends {
  stockValue: number;
  /** En değerli depo önce */
  warehouseValues: WarehouseValue[];
  days: DayTotal[];
}

/**
 * Genel bakış verileri. Backend'de ayrı bir dashboard endpoint'i yok: sayılar mevcut liste
 * endpoint'lerinden limit=1 ile istenip meta.total okunarak, toplamlar ise tüm sayfalar
 * çekilip burada hesaplanarak bulunur.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly products = inject(ProductsService);
  private readonly orders = inject(PurchaseOrdersService);
  private readonly movements = inject(StockMovementsService);

  summary(): Observable<DashboardSummary> {
    const one = { page: 1, limit: 1 };
    return forkJoin({
      allProducts: this.products.list(one),
      lowStock: this.products.list({
        page: 1,
        limit: 6,
        lowStock: true,
        sortBy: 'stock',
        order: 'asc',
      }),
      pending: this.orders.list({ page: 1, limit: 5, status: 'PENDING' }),
      approved: this.orders.list({ page: 1, limit: 5, status: 'APPROVED' }),
      today: this.movements.list({ ...one, startDate: startOfDay().toISOString() }),
      recent: this.movements.list({ page: 1, limit: 8, sortBy: 'createdAt', order: 'desc' }),
    }).pipe(
      map((r) => ({
        productCount: r.allProducts.meta.total,
        lowStockCount: r.lowStock.meta.total,
        pendingOrderCount: r.pending.meta.total,
        approvedOrderCount: r.approved.meta.total,
        todayMovementCount: r.today.meta.total,
        lowStock: r.lowStock.data,
        openOrders: [...r.approved.data, ...r.pending.data].slice(0, 6),
        recentMovements: r.recent.data,
      })),
    );
  }

  /** Stok değeri ve son `dayCount` günün (bugün dahil) günlük giriş/çıkış toplamları */
  trends(dayCount: number): Observable<DashboardTrends> {
    const firstDay = startOfDay();
    firstDay.setDate(firstDay.getDate() - (dayCount - 1));
    const since = { startDate: firstDay.toISOString() };

    return forkJoin({
      products: fetchAll((page, limit) => this.products.list({ page, limit })),
      ins: fetchAll((page, limit) => this.movements.list({ page, limit, ...since, type: 'IN' })),
      outs: fetchAll((page, limit) => this.movements.list({ page, limit, ...since, type: 'OUT' })),
    }).pipe(
      map(({ products, ins, outs }) => {
        const warehouseValues = stockValueByWarehouse(products);
        return {
          stockValue: warehouseValues.reduce((sum, w) => sum + w.value, 0),
          warehouseValues,
          days: dailyTotals(firstDay, dayCount, ins, outs),
        };
      }),
    );
  }
}

/** Stok × birim fiyat, depolara göre toplanmış; en değerli depo önce */
export function stockValueByWarehouse(products: Product[]): WarehouseValue[] {
  const byWarehouse = new Map<string, number>();
  for (const p of products) {
    const name = p.warehouse.name;
    byWarehouse.set(name, (byWarehouse.get(name) ?? 0) + p.stock * p.price);
  }
  return [...byWarehouse]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

/** Her gün için giriş ve çıkış miktarlarının toplamı (hareket olmayan günler 0) */
export function dailyTotals(
  firstDay: Date,
  dayCount: number,
  ins: StockMovement[],
  outs: StockMovement[],
): DayTotal[] {
  const days: DayTotal[] = Array.from({ length: dayCount }, (_, i) => {
    const date = new Date(firstDay);
    date.setDate(firstDay.getDate() + i);
    return { date, in: 0, out: 0 };
  });
  // Hareketin tarihi kaçıncı güne düşüyor (yaz saati değişiminde de doğru: yuvarlanır)
  const dayIndex = (iso: string) =>
    Math.round((startOfDay(new Date(iso)).getTime() - firstDay.getTime()) / 86_400_000);

  for (const m of ins) {
    const day = days[dayIndex(m.createdAt)];
    if (day) day.in += m.quantity;
  }
  for (const m of outs) {
    const day = days[dayIndex(m.createdAt)];
    if (day) day.out += m.quantity;
  }
  return days;
}
