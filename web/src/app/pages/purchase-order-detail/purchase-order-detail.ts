import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzResultModule } from 'ng-zorro-antd/result';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/http/api-error';
import { lastListParams } from '../../core/http/list-state';
import {
  ALLOWED_TRANSITIONS,
  ORDER_STATUS,
  OrderStatus,
  PurchaseOrderDetail as OrderDetail,
} from '../purchase-orders/purchase-order.models';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import { CapacityCheck } from '../warehouses/capacity-check';

/** Sipariş detayı: kalemler ve durum işlemleri (/purchase-orders/:id) */
@Component({
  selector: 'app-purchase-order-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    NzButtonModule,
    NzDescriptionsModule,
    NzIconModule,
    NzModalModule,
    NzPopconfirmModule,
    NzResultModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  templateUrl: './purchase-order-detail.html',
  providers: [CapacityCheck],
  styleUrl: './purchase-order-detail.css',
})
export class PurchaseOrderDetail {
  private readonly service = inject(PurchaseOrdersService);
  private readonly message = inject(NzMessageService);
  private readonly capacity = inject(CapacityCheck);
  private readonly auth = inject(AuthService);
  /** "Geri" linki listeye son bırakılan sayfa ve filtrelerle döner */
  protected readonly backParams = lastListParams('/purchase-orders');
  protected readonly status = ORDER_STATUS;

  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly order = signal<OrderDetail | null>(null);
  protected readonly notFound = signal(false);
  protected readonly updating = signal<OrderStatus | null>(null);

  /**
   * Görünecek durum butonları: hem siparişin şu anki durumundan geçilebilen
   * hem de kullanıcının rolünün izin verdiği durumlar.
   * Personel yalnızca teslim alabilir (backend'deki kuralla aynı).
   */
  protected readonly actions = computed(() => {
    const order = this.order();
    if (!order) return [];
    return ALLOWED_TRANSITIONS[order.status].filter((next) =>
      this.auth.can(next === 'RECEIVED' ? 'orders.receive' : 'orders.manage'),
    );
  });

  /** Buton yazıları ve onay soruları */
  protected readonly actionText: Record<OrderStatus, { button: string; confirm: string }> = {
    PENDING: { button: '', confirm: '' },
    APPROVED: { button: 'Onayla', confirm: 'Sipariş onaylansın mı?' },
    RECEIVED: {
      button: 'Teslim al',
      confirm: 'Teslim alınsın mı? Kalemlerdeki miktarlar stoklara eklenecek.',
    },
    CANCELLED: { button: 'İptal et', confirm: 'Sipariş iptal edilsin mi? Bu işlem geri alınamaz.' },
  };

  constructor() {
    this.load();
  }

  private load(): void {
    this.service.get(this.id).subscribe({
      next: (order) => this.order.set(order),
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400)) {
          this.notFound.set(true);
        } else {
          this.message.error(errorMessage(err));
        }
      },
    });
  }

  protected changeStatus(next: OrderStatus): void {
    this.updating.set(next);
    // Teslim almak stokları artırır: depo kapasitesi aşılacaksa önce sorulur
    const items = next === 'RECEIVED' ? (this.order()?.items ?? []) : [];
    this.capacity.confirmForItems(items).subscribe((ok) => {
      if (ok) this.submitStatus(next);
      else this.updating.set(null);
    });
  }

  private submitStatus(next: OrderStatus): void {
    this.service.updateStatus(this.id, next).subscribe({
      next: (order) => {
        this.order.set(order);
        this.updating.set(null);
        this.message.success(
          next === 'RECEIVED'
            ? `${order.orderNumber} teslim alındı, stoklar güncellendi`
            : `${order.orderNumber}: ${this.status[next].label}`,
        );
      },
      error: (err: unknown) => {
        // Ör. başka biri aynı anda durumu değiştirdiyse 409; güncel hâli yeniden yükle
        this.message.error(errorMessage(err));
        this.updating.set(null);
        this.load();
      },
    });
  }
}
