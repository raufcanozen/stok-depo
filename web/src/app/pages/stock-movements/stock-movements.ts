import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule, NzSelectOptionInterface } from 'ng-zorro-antd/select';
import { NzTableModule, NzTableSortOrder } from 'ng-zorro-antd/table';
import { AuthService } from '../../core/auth/auth.service';
import { dateStamp, downloadCsv } from '../../core/export/csv';
import { errorMessage } from '../../core/http/api-error';
import { fetchAll } from '../../core/http/fetch-all';
import { listState } from '../../core/http/list-state';
import { PageHeader } from '../../shared/page-header/page-header';
import { SearchInput } from '../../shared/search-input/search-input';
import { ProductsService } from '../products/products.service';
import {
  MOVEMENT_LABELS,
  MovementType,
  StockMovement,
  StockMovementQuery,
} from './stock-movement.models';
import { StockMovementsService } from './stock-movements.service';

/** Tüm ürünlerin stok hareketleri: filtreleme ve yeni hareket ekleme */
@Component({
  selector: 'app-stock-movements',
  imports: [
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
    PageHeader,
    SearchInput,
  ],
  templateUrl: './stock-movements.html',
  styleUrl: './stock-movements.css',
})
export class StockMovements {
  private readonly service = inject(StockMovementsService);
  private readonly productsService = inject(ProductsService);
  private readonly message = inject(NzMessageService);
  protected readonly auth = inject(AuthService);
  protected readonly labels = MOVEMENT_LABELS;

  // Yetkiler backend'deki @Roles ile aynı
  protected readonly canMove = this.auth.hasRole('ADMIN', 'WAREHOUSE_MANAGER', 'STAFF');
  protected readonly canAdjust = this.auth.hasRole('ADMIN', 'WAREHOUSE_MANAGER');

  /** Tür filtresi ve formdaki tür seçenekleri */
  protected readonly typeOptions: NzSelectOptionInterface[] = (
    Object.keys(MOVEMENT_LABELS) as MovementType[]
  ).map((type) => ({ label: MOVEMENT_LABELS[type], value: type }));
  /** Formda personel sayım düzeltmesi seçemez */
  protected readonly formTypeOptions = this.typeOptions.filter(
    (o) => this.canAdjust || o.value !== 'ADJUSTMENT',
  );
  protected readonly productOptions = signal<NzSelectOptionInterface[]>([]);

  // ---- Liste ----
  protected readonly list = listState<StockMovementQuery>({
    page: 1,
    limit: 20,
    sortBy: 'createdAt',
    order: 'desc',
  });
  protected readonly query = this.list.query;
  protected readonly rows = signal<StockMovement[]>([]);
  protected readonly total = signal<number | null>(null);
  protected readonly loading = signal(false);
  /** Tarih seçicide görünen aralık, sorgudaki tarihlerden */
  protected readonly dateRange = computed(() => {
    const { startDate, endDate } = this.query();
    return startDate && endDate ? [new Date(startDate), new Date(endDate)] : [];
  });
  /** Süren liste isteği: yenisi başlarken iptal edilir (eski yanıt yeni sonucu ezmesin) */
  private loadSub?: Subscription;

  /** Gelecek tarihler seçilemez */
  protected readonly disableFuture = (date: Date): boolean => date > new Date();

  protected load(): void {
    this.loading.set(true);
    this.loadSub?.unsubscribe();
    this.loadSub = this.service.list(this.query()).subscribe({
      next: (res) => {
        this.rows.set(res.data);
        this.total.set(res.meta.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  /** Ürün filtresi ve formdaki ürün listesi için (backend en fazla 100 kayıt verir) */
  private loadProducts(): void {
    this.productsService.list({ page: 1, limit: 100, sortBy: 'name', order: 'asc' }).subscribe({
      next: (res) =>
        this.productOptions.set(
          res.data.map((p) => ({ label: `${p.name} (${p.sku})`, value: p.id })),
        ),
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  private setQuery(change: Partial<StockMovementQuery>): void {
    // Sorgu aynı kaldıysa (ör. zaten 1. sayfadayken) adres değişmez; liste elle yenilenir
    if (!this.list.set(change)) this.load();
  }

  protected onPageChange(page: number): void {
    this.setQuery({ page });
  }

  protected onPageSizeChange(limit: number): void {
    this.setQuery({ limit, page: 1 });
  }

  protected onSort(order: NzTableSortOrder): void {
    this.setQuery({ order: order === 'ascend' ? 'asc' : 'desc' });
  }

  protected onSearch(search: string): void {
    this.setQuery({ search, page: 1 });
  }

  protected onTypeFilter(type: MovementType | null): void {
    this.setQuery({ type: type ?? undefined, page: 1 });
  }

  protected onProductFilter(productId: number | null): void {
    this.setQuery({ productId: productId ?? undefined, page: 1 });
  }

  /** Seçilen günlerin tamamı dahil: başlangıç 00:00, bitiş 23:59 */
  protected onDateRange(range: Date[] | null): void {
    const [start, end] = range ?? [];
    this.setQuery({
      startDate: start ? new Date(new Date(start).setHours(0, 0, 0, 0)).toISOString() : undefined,
      endDate: end ? new Date(new Date(end).setHours(23, 59, 59, 999)).toISOString() : undefined,
      page: 1,
    });
  }

  // ---- CSV dışa aktarma ----
  protected readonly exporting = signal(false);

  /** Mevcut filtrelerle tüm hareketleri çekip CSV olarak indirir */
  protected exportCsv(): void {
    this.exporting.set(true);
    fetchAll((page, limit) => this.service.list({ ...this.query(), page, limit })).subscribe({
      next: (movements) => {
        downloadCsv(
          `stok-hareketleri-${dateStamp()}.csv`,
          [
            'Tarih',
            'SKU',
            'Ürün',
            'Tür',
            'Değişim',
            'Önceki stok',
            'Yeni stok',
            'Sipariş',
            'Kullanıcı',
            'Not',
          ],
          movements.map((m) => [
            this.csvDate(m.createdAt),
            m.product.sku,
            m.product.name,
            this.labels[m.type],
            m.newStock - m.previousStock,
            m.previousStock,
            m.newStock,
            m.purchaseOrder?.orderNumber,
            m.user.name,
            m.note,
          ]),
        );
        this.exporting.set(false);
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.exporting.set(false);
      },
    });
  }

  /** CSV'deki tarih: 30.11.2026 14:05 (yerel saat) */
  private csvDate(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /** Tabloda gösterilen işaretli değişim: +10, −5 */
  protected signedChange(m: StockMovement): string {
    const diff = m.newStock - m.previousStock;
    return diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : '0';
  }

  // ---- Yeni hareket penceresi ----
  protected readonly modalOpen = signal(false);
  protected readonly saving = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    productId: new FormControl<number | null>(null, Validators.required),
    type: new FormControl<MovementType>('IN', { nonNullable: true }),
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(1_000_000)]],
    note: ['', Validators.maxLength(255)],
  });

  /** Seçili tür, signal olarak (şablon ve kurallar buna göre değişir) */
  protected readonly selectedType = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });

  constructor() {
    // Sorgu her değiştiğinde (filtre, sayfa, geri tuşu) liste yeniden yüklenir
    effect(() => {
      this.query();
      untracked(() => this.load());
    });
    this.loadProducts();

    // Sayımda girilen değer "gerçek stok" olduğu için 0 olabilir; giriş/çıkışta en az 1
    effect(() => {
      const quantity = this.form.controls.quantity;
      quantity.setValidators([
        Validators.required,
        Validators.min(this.selectedType() === 'ADJUSTMENT' ? 0 : 1),
        Validators.max(1_000_000),
      ]);
      quantity.updateValueAndValidity();
    });
  }

  protected openCreate(): void {
    this.form.reset({
      productId: this.query().productId ?? null,
      type: 'IN',
      quantity: 1,
      note: '',
    });
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
  }

  protected save(): void {
    if (this.form.invalid) {
      Object.values(this.form.controls).forEach((control) => {
        control.markAsDirty();
        control.updateValueAndValidity();
      });
      return;
    }

    const { productId, type, quantity, note } = this.form.getRawValue();
    const input = { quantity, note: note.trim() || undefined };
    const id = productId!;
    const request =
      type === 'IN'
        ? this.service.increase(id, input)
        : type === 'OUT'
          ? this.service.decrease(id, input)
          : this.service.adjust(id, quantity, input.note);

    this.saving.set(true);
    request.subscribe({
      next: (movement) => {
        this.message.success(
          `${movement.product.name}: stok ${movement.previousStock} → ${movement.newStock}`,
        );
        this.saving.set(false);
        this.modalOpen.set(false);
        this.setQuery({ page: 1 });
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }
}
