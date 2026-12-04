import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { endOfDay, localDate, startOfDay } from '../../core/format/date';
import { errorMessage } from '../../core/http/api-error';
import { StockChangePipe } from '../../shared/pipes/stock-change.pipe';
import { Product } from '../products/product.models';
import { ORDER_STATUS, PurchaseOrder } from '../purchase-orders/purchase-order.models';
import { MOVEMENT_LABELS } from '../stock-movements/stock-movement.models';
import {
  DashboardService,
  DashboardSummary,
  DashboardTrends,
  WarehouseValue,
} from './dashboard.service';
import { MovementChart } from './movement-chart';

/** Grafikte gösterilen gün sayısı (bugün dahil) */
const TREND_DAYS = 14;

/** Genel bakış. Veriler DashboardService'ten gelir; bu bileşen yalnızca gösterir. */
@Component({
  selector: 'app-dashboard',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    NzSpinModule,
    NzTagModule,
    MovementChart,
    StockChangePipe,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private readonly dashboard = inject(DashboardService);
  private readonly message = inject(NzMessageService);
  protected readonly orderStatus = ORDER_STATUS;
  protected readonly movementLabels = MOVEMENT_LABELS;

  protected readonly today = new Date();
  /** "Bugünkü stok hareketi" kutusu, hareket listesini bugünün tarihiyle filtreli açar */
  protected readonly todayRange = {
    startDate: startOfDay().toISOString(),
    endDate: endOfDay().toISOString(),
  };

  protected readonly summary = signal<DashboardSummary | null>(null);
  /** Toplamlar tüm kayıtları çektiği için ayrı yüklenir; sayılar onları beklemez */
  protected readonly trends = signal<DashboardTrends | null>(null);

  constructor() {
    this.dashboard.summary().subscribe({
      next: (summary) => this.summary.set(summary),
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
    this.dashboard.trends(TREND_DAYS).subscribe({
      next: (trends) => this.trends.set(trends),
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  /** Depo çubuğu: en değerli depoya göre oran */
  protected share(w: WarehouseValue, top: WarehouseValue): number {
    return top.value > 0 ? (w.value / top.value) * 100 : 0;
  }

  /** Meter dolgusu: stok / kritik stok oranı (en fazla %100) */
  protected fill(p: Product): number {
    if (p.criticalStock === 0) return 0;
    return Math.min(100, Math.round((p.stock / p.criticalStock) * 100));
  }

  /** Teslim tarihi geçmiş mi? (yalnızca onaylanmış, henüz teslim alınmamış siparişler) */
  protected isOverdue(o: PurchaseOrder): boolean {
    if (o.status !== 'APPROVED' || !o.expectedDate) return false;
    // 'YYYY-MM-DD' biçimindeki tarihler metin olarak doğru sıralanır
    return o.expectedDate < localDate();
  }
}
