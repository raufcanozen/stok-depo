import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule, NzSelectOptionInterface } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { localDate, startOfDay } from '../../core/format/date';
import { AuthService } from '../../core/auth/auth.service';
import { revealErrors } from '../../core/forms/reveal-errors';
import { errorMessage } from '../../core/http/api-error';
import { listPage } from '../../core/http/list-page';
import { PageHeader } from '../../shared/page-header/page-header';
import { SearchInput } from '../../shared/search-input/search-input';
import { ProductsService } from '../products/products.service';
import { SuppliersService } from '../suppliers/suppliers.service';
import {
  ORDER_STATUS,
  OrderStatus,
  PurchaseOrder,
  PurchaseOrderQuery,
} from './purchase-order.models';
import { PurchaseOrdersService } from './purchase-orders.service';

@Component({
  selector: 'app-purchase-orders',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzDatePickerModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeader,
    SearchInput,
  ],
  templateUrl: './purchase-orders.html',
  styleUrl: './purchase-orders.css',
})
export class PurchaseOrders {
  private readonly service = inject(PurchaseOrdersService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly productsService = inject(ProductsService);
  private readonly message = inject(NzMessageService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly auth = inject(AuthService);
  protected readonly status = ORDER_STATUS;

  // Sipariş oluşturma yetkisi backend'deki @Roles ile aynı
  protected readonly canCreate = this.auth.can('orders.manage');

  protected readonly statusOptions: NzSelectOptionInterface[] = (
    Object.keys(ORDER_STATUS) as OrderStatus[]
  ).map((s) => ({ label: ORDER_STATUS[s].label, value: s }));
  protected readonly supplierOptions = signal<NzSelectOptionInterface[]>([]);
  protected readonly productOptions = signal<NzSelectOptionInterface[]>([]);

  // ---- Liste ----
  protected readonly list = listPage<PurchaseOrder, PurchaseOrderQuery>(
    (query) => this.service.list(query),
    {
      page: 1,
      limit: 10,
      sortBy: 'createdAt',
      order: 'desc',
    },
  );

  /** Tedarikçi ve ürün seçenekleri (backend en fazla 100 kayıt verir) */
  private loadOptions(): void {
    const all = { page: 1, limit: 100, sortBy: 'name', order: 'asc' as const };
    forkJoin([this.suppliersService.list(all), this.productsService.list(all)]).subscribe({
      next: ([suppliers, products]) => {
        this.supplierOptions.set(suppliers.data.map((s) => ({ label: s.name, value: s.id })));
        this.productOptions.set(
          products.data.map((p) => ({ label: `${p.name} (${p.sku})`, value: p.id })),
        );
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  protected onStatusFilter(status: OrderStatus | null): void {
    this.list.setQuery({ status: status ?? undefined, page: 1 });
  }

  protected onSupplierFilter(supplierId: number | null): void {
    this.list.setQuery({ supplierId: supplierId ?? undefined, page: 1 });
  }

  // ---- Yeni sipariş penceresi ----
  protected readonly modalOpen = signal(false);
  protected readonly saving = signal(false);

  /** Bir sipariş kalemi: ürün, miktar, birim fiyat */
  private newItem() {
    return this.fb.group({
      productId: new FormControl<number | null>(null, Validators.required),
      quantity: [1, [Validators.required, Validators.min(1), Validators.max(100_000)]],
      unitPrice: new FormControl<number | null>(null, [
        Validators.required,
        Validators.min(0),
        Validators.max(99_999_999.99),
      ]),
    });
  }

  // Kurallar backend'deki CreatePurchaseOrderDto ile aynı
  protected readonly form = this.fb.group({
    supplierId: new FormControl<number | null>(null, Validators.required),
    expectedDate: new FormControl<Date | null>(null),
    note: ['', Validators.maxLength(1000)],
    items: this.fb.array([this.newItem()]),
  });

  /** Formun güncel değeri, signal olarak */
  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Ekranda gösterilen tahmini toplam. Kesin toplamı backend hesaplar. */
  protected readonly formTotal = computed(() =>
    (this.formValue().items ?? []).reduce(
      (sum, item) => sum + (item.quantity ?? 0) * (item.unitPrice ?? 0),
      0,
    ),
  );

  /** Her satır için ürün seçenekleri: başka satırda seçilmiş ürünler seçilemez */
  protected readonly itemOptions = computed(() => {
    const chosen = (this.formValue().items ?? []).map((item) => item.productId);
    return chosen.map((own) =>
      this.productOptions().map((o) => ({
        ...o,
        disabled: o.value !== own && chosen.includes(o.value),
      })),
    );
  });

  constructor() {
    this.loadOptions();
  }

  protected get items() {
    return this.form.controls.items;
  }

  protected addItem(): void {
    this.items.push(this.newItem());
  }

  protected removeItem(index: number): void {
    this.items.removeAt(index);
  }

  protected openCreate(): void {
    this.items.clear();
    this.items.push(this.newItem());
    this.form.reset();
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
  }

  /** Beklenen teslim tarihi bugünden önce olamaz */
  protected readonly disablePast = (date: Date): boolean => date < startOfDay();

  protected save(): void {
    if (this.form.invalid) {
      revealErrors(this.form);
      return;
    }

    const value = this.form.getRawValue();
    this.saving.set(true);
    this.service
      .create({
        supplierId: value.supplierId!,
        // Backend 'YYYY-MM-DD' bekler (yerel güne göre)
        expectedDate: value.expectedDate ? localDate(value.expectedDate) : undefined,
        note: value.note.trim() || undefined,
        items: value.items.map((item) => ({
          productId: item.productId!,
          quantity: item.quantity,
          unitPrice: item.unitPrice!,
        })),
      })
      .subscribe({
        next: (order) => {
          this.message.success(`${order.orderNumber} oluşturuldu`);
          this.saving.set(false);
          this.modalOpen.set(false);
          void this.router.navigate(['/purchase-orders', order.id]);
        },
        error: (err: unknown) => {
          this.message.error(errorMessage(err));
          this.saving.set(false);
        },
      });
  }
}
