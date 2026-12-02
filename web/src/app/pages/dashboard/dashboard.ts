import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { errorMessage } from '../../core/http/api-error';
import { fetchAll } from '../../core/http/fetch-all';
import { Product } from '../products/product.models';
import { ProductsService } from '../products/products.service';
import { ORDER_STATUS, PurchaseOrder } from '../purchase-orders/purchase-order.models';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import { MOVEMENT_LABELS, StockMovement } from '../stock-movements/stock-movement.models';
import { StockMovementsService } from '../stock-movements/stock-movements.service';
import { DayTotal, MovementChart } from './movement-chart';

/** Dashboard'daki sayılar */
interface Summary {
  productCount: number;
  lowStockCount: number;
  pendingOrderCount: number;
  approvedOrderCount: number;
  todayMovementCount: number;
}

interface WarehouseValue {
  name: string;
  value: number;
}
const TREND_DAYS = 14;

@Component({
  selector: 'app-dashboard',
  imports: [CurrencyPipe, DatePipe, RouterLink, NzSpinModule, NzTagModule, MovementChart],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private readonly products = inject(ProductsService);
  private readonly orders = inject(PurchaseOrdersService);
  private readonly movements = inject(StockMovementsService);
  private readonly message = inject(NzMessageService);
  protected readonly orderStatus = ORDER_STATUS;
  protected readonly movementLabels = MOVEMENT_LABELS;

  protected readonly summary = signal<Summary | null>(null);
  protected readonly lowStock = signal<Product[]>([]);
  protected readonly openOrders = signal<PurchaseOrder[]>([]);
  protected readonly recentMovements = signal<StockMovement[]>([]);
  protected readonly today = new Date();
  protected readonly todayRange = {
    startDate: new Date(new Date().setHours(0, 0, 0, 0)).toISOString(),
    endDate: new Date(new Date().setHours(23, 59, 59, 999)).toISOString(),
  };

  /** Toplam stok değeri (stok × birim fiyat) ve depolara göre dağılımı */
  protected readonly stockValue = signal<number | null>(null);
  protected readonly warehouseValues = signal<WarehouseValue[]>([]);
  /** Son 14 günün günlük giriş/çıkış toplamları */
  protected readonly trend = signal<DayTotal[] | null>(null);

  constructor() {
    this.load();
    this.loadTrends();
  }

  /**
   * Toplu veriler: tüm ürünler ve son 14 günün giriş/çıkış hareketleri sayfa sayfa çekilir.
   * Sayılar beklemesin diye ayrı yüklenir.
   */
  private loadTrends(): void {
    const firstDay = new Date();
    firstDay.setHours(0, 0, 0, 0);
    firstDay.setDate(firstDay.getDate() - (TREND_DAYS - 1));
    const since = { startDate: firstDay.toISOString() };

    forkJoin({
      products: fetchAll((page, limit) => this.products.list({ page, limit })),
      ins: fetchAll((page, limit) => this.movements.list({ page, limit, ...since, type: 'IN' })),
      outs: fetchAll((page, limit) => this.movements.list({ page, limit, ...since, type: 'OUT' })),
    }).subscribe({
      next: ({ products, ins, outs }) => {
        // Stok değeri: depolara göre topla, büyükten küçüğe sırala
        const byWarehouse = new Map<string, number>();
        for (const p of products) {
          const name = p.warehouse.name;
          byWarehouse.set(name, (byWarehouse.get(name) ?? 0) + p.stock * p.price);
        }
        const values = [...byWarehouse].map(([name, value]) => ({ name, value }));
        this.warehouseValues.set(values.sort((a, b) => b.value - a.value));
        this.stockValue.set(values.reduce((sum, w) => sum + w.value, 0));

        // Her gün için boş kayıt, sonra hareketler ilgili güne eklenir
        const days: DayTotal[] = Array.from({ length: TREND_DAYS }, (_, i) => {
          const date = new Date(firstDay);
          date.setDate(firstDay.getDate() + i);
          return { date, in: 0, out: 0 };
        });
        const dayIndex = (iso: string) =>
          Math.round((new Date(iso).setHours(0, 0, 0, 0) - firstDay.getTime()) / 86_400_000);
        for (const m of ins) {
          const day = days[dayIndex(m.createdAt)];
          if (day) day.in += m.quantity;
        }
        for (const m of outs) {
          const day = days[dayIndex(m.createdAt)];
          if (day) day.out += m.quantity;
        }
        this.trend.set(days);
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  protected share(w: WarehouseValue): number {
    const top = this.warehouseValues()[0]?.value ?? 0;
    return top > 0 ? (w.value / top) * 100 : 0;
  }

  private load(): void {
    const one = { page: 1, limit: 1 };
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();

    forkJoin({
      allProducts: this.products.list(one),
      // Kritik stoktakiler: stoğu en az olan önce
      lowStock: this.products.list({
        page: 1,
        limit: 6,
        lowStock: true,
        sortBy: 'stock',
        order: 'asc',
      }),
      pending: this.orders.list({ page: 1, limit: 5, status: 'PENDING' }),
      approved: this.orders.list({ page: 1, limit: 5, status: 'APPROVED' }),
      todayMovements: this.movements.list({ ...one, startDate: todayStart }),
      recent: this.movements.list({ page: 1, limit: 8, sortBy: 'createdAt', order: 'desc' }),
    }).subscribe({
      next: (r) => {
        this.summary.set({
          productCount: r.allProducts.meta.total,
          lowStockCount: r.lowStock.meta.total,
          pendingOrderCount: r.pending.meta.total,
          approvedOrderCount: r.approved.meta.total,
          todayMovementCount: r.todayMovements.meta.total,
        });
        this.lowStock.set(r.lowStock.data);
        // Açık siparişler: önce teslim bekleyenler, sonra onay bekleyenler
        this.openOrders.set([...r.approved.data, ...r.pending.data].slice(0, 6));
        this.recentMovements.set(r.recent.data);
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  /** Meter dolgusu: stok / kritik stok oranı (en fazla %100) */
  protected fill(p: Product): number {
    if (p.criticalStock === 0) return 0;
    return Math.min(100, Math.round((p.stock / p.criticalStock) * 100));
  }

  /** Teslim tarihi geçmiş mi? (yalnızca onaylanmış, henüz teslim alınmamış siparişler) */
  protected isOverdue(o: PurchaseOrder): boolean {
    if (o.status !== 'APPROVED' || !o.expectedDate) return false;
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    // 'YYYY-MM-DD' biçimindeki tarihler metin olarak doğru sıralanır
    return o.expectedDate < todayStr;
  }

  protected signedChange(m: StockMovement): string {
    const diff = m.newStock - m.previousStock;
    return diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : '0';
  }
}
