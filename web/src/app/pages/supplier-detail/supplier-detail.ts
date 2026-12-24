import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzResultModule } from 'ng-zorro-antd/result';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { errorMessage } from '../../core/http/api-error';
import { fetchAll } from '../../core/http/fetch-all';
import { lastListParams } from '../../core/http/list-state';
import { ORDER_STATUS, PurchaseOrder } from '../purchase-orders/purchase-order.models';
import { PurchaseOrdersService } from '../purchase-orders/purchase-orders.service';
import { Supplier } from '../suppliers/supplier.models';
import { SuppliersService } from '../suppliers/suppliers.service';

/**
 * Tedarikçi detayı (/suppliers/:id): iletişim bilgileri, sipariş özeti ve siparişleri.
 * Veriler mevcut GET /api/suppliers/:id ve GET /api/purchase-orders?supplierId= ile alınır.
 */
@Component({
  selector: 'app-supplier-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    NzButtonModule,
    NzDescriptionsModule,
    NzIconModule,
    NzResultModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  templateUrl: './supplier-detail.html',
  styleUrls: ['../../shared/styles/detail-page.css', './supplier-detail.css'],
})
export class SupplierDetail {
  private readonly suppliers = inject(SuppliersService);
  private readonly orders = inject(PurchaseOrdersService);
  private readonly message = inject(NzMessageService);
  /** "Geri" linki listeye son bırakılan sayfa ve filtrelerle döner */
  protected readonly backParams = lastListParams('/suppliers');
  protected readonly status = ORDER_STATUS;

  /** Adres çubuğundaki id (/suppliers/5 → 5) */
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly supplier = signal<Supplier | null>(null);
  protected readonly orderList = signal<PurchaseOrder[]>([]);
  protected readonly notFound = signal(false);

  /** Teslim alınan siparişlerin toplam tutarı */
  protected readonly receivedTotal = computed(() =>
    this.orderList()
      .filter((o) => o.status === 'RECEIVED')
      .reduce((sum, o) => sum + o.totalAmount, 0),
  );
  /** Onay veya teslim bekleyen siparişler */
  protected readonly openCount = computed(
    () => this.orderList().filter((o) => o.status === 'PENDING' || o.status === 'APPROVED').length,
  );
  /** Liste en yeniden eskiye sıralı geldiği için ilk sipariş en sonuncusudur */
  protected readonly lastOrderAt = computed(() => this.orderList()[0]?.createdAt ?? null);

  constructor() {
    forkJoin([
      this.suppliers.get(this.id),
      fetchAll((page, limit) =>
        this.orders.list({ page, limit, supplierId: this.id, sortBy: 'createdAt', order: 'desc' }),
      ),
    ]).subscribe({
      next: ([supplier, orders]) => {
        this.supplier.set(supplier);
        this.orderList.set(orders);
      },
      error: (err: unknown) => {
        // Olmayan (veya silinmiş) tedarikçi ya da /suppliers/abc gibi bir adres
        if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400)) {
          this.notFound.set(true);
        } else {
          this.message.error(errorMessage(err));
        }
      },
    });
  }
}
