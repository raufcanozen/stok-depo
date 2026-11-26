import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { errorMessage } from '../../core/http/api-error';
import { Product } from '../products/product.models';
import { ProductsService } from '../products/products.service';
import { ORDER_STATUS, PurchaseOrder } from '../purchase-orders/purchase-order.models';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import { MOVEMENT_LABELS, StockMovement } from '../stock-movements/stock-movement.models';
import { StockMovementsService } from '../stock-movements/stock-movements.service';

/** Dashboard'daki sayılar */
interface Summary {
  productCount: number;
  lowStockCount: number;
  pendingOrderCount: number;
  approvedOrderCount: number;
  todayMovementCount: number;
}

/**
 * Genel bakış. Backend'de ayrı bir dashboard endpoint'i yok: sayılar mevcut liste
 * endpoint'lerinden limit=1 ile istenip meta.total okunarak alınır.
 */
@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, NzSpinModule, NzTagModule],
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

  constructor() {
    this.load();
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