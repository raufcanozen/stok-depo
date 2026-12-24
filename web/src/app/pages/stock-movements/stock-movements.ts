import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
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
import { StockChangePipe } from '../../shared/pipes/stock-change.pipe';
import { AuthService } from '../../core/auth/auth.service';
import { ExportFormat, exportTable } from '../../core/export/export';
import { endOfDay, localDate, localDateTime, startOfDay } from '../../core/format/date';
import { errorMessage } from '../../core/http/api-error';
import { fetchAll } from '../../core/http/fetch-all';
import { revealErrors } from '../../core/forms/reveal-errors';
import { listPage } from '../../core/http/list-page';
import { ExportMenu } from '../../shared/export-menu/export-menu';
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
import { CapacityCheck } from '../warehouses/capacity-check';

/** Tüm ürünlerin stok hareketleri: filtreleme ve yeni hareket ekleme */
@Component({
  selector: 'app-stock-movements',
  imports: [
    StockChangePipe,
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
    ExportMenu,
    PageHeader,
    SearchInput,
  ],
  templateUrl: './stock-movements.html',
  providers: [CapacityCheck],
  styleUrl: './stock-movements.css',
})
export class StockMovements {
  private readonly service = inject(StockMovementsService);
  private readonly productsService = inject(ProductsService);
  private readonly message = inject(NzMessageService);
  private readonly capacity = inject(CapacityCheck);
  protected readonly auth = inject(AuthService);
  protected readonly labels = MOVEMENT_LABELS;

  // Yetkiler: core/auth/permissions.ts
  protected readonly canMove = this.auth.can('stock.move');
  protected readonly canAdjust = this.auth.can('stock.adjust');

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
  protected readonly list = listPage<StockMovement, StockMovementQuery>(
    (query) => this.service.list(query),
    {
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      order: 'desc',
    },
  );
  /** Tarih seçicide görünen aralık, sorgudaki tarihlerden */
  protected readonly dateRange = computed(() => {
    const { startDate, endDate } = this.list.query();
    return startDate && endDate ? [new Date(startDate), new Date(endDate)] : [];
  });

  /** Gelecek tarihler seçilemez */
  protected readonly disableFuture = (date: Date): boolean => date > new Date();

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

  protected onTypeFilter(type: MovementType | null): void {
    this.list.setQuery({ type: type ?? undefined, page: 1 });
  }

  protected onProductFilter(productId: number | null): void {
    this.list.setQuery({ productId: productId ?? undefined, page: 1 });
  }

  /** Seçilen günlerin tamamı dahil: başlangıç 00:00, bitiş 23:59 */
  protected onDateRange(range: Date[] | null): void {
    const [start, end] = range ?? [];
    this.list.setQuery({
      startDate: start ? startOfDay(start).toISOString() : undefined,
      endDate: end ? endOfDay(end).toISOString() : undefined,
      page: 1,
    });
  }

  // ---- Dışa aktarma (CSV, Excel, PDF) ----
  protected readonly exporting = signal(false);

  /** Mevcut filtrelerle tüm hareketleri çekip seçilen biçimde indirir */
  protected exportList(format: ExportFormat): void {
    this.exporting.set(true);
    fetchAll((page, limit) => this.service.list({ ...this.list.query(), page, limit })).subscribe({
      next: (movements) => {
        const headers = [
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
        ];
        const rows = movements.map((m) => [
          localDateTime(new Date(m.createdAt)),
          m.product.sku,
          m.product.name,
          this.labels[m.type],
          m.newStock - m.previousStock,
          m.previousStock,
          m.newStock,
          m.purchaseOrder?.orderNumber,
          m.user.name,
          m.note,
        ]);
        exportTable(format, {
          fileName: `stok-hareketleri-${localDate()}`,
          title: 'Stok hareketleri',
          headers,
          rows,
        })
          .catch(() => this.message.error('Dosya oluşturulamadı'))
          .finally(() => this.exporting.set(false));
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.exporting.set(false);
      },
    });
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
      productId: this.list.query().productId ?? null,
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
      revealErrors(this.form);
      return;
    }

    const { productId, type, quantity, note } = this.form.getRawValue();
    const input = { quantity, note: note.trim() || undefined };
    const id = productId!;

    // Giriş ve sayım stoğu artırabilir: depo kapasitesi aşılacaksa önce sorulur
    this.saving.set(true);
    const check =
      type === 'OUT'
        ? of(true)
        : this.capacity.confirmForProduct(id, (current) =>
            type === 'IN' ? current + quantity : quantity,
          );
    check.subscribe((ok) => {
      if (ok) this.submit(id, type, input);
      else this.saving.set(false);
    });
  }

  private submit(id: number, type: MovementType, input: { quantity: number; note?: string }): void {
    const { quantity } = input;
    const request =
      type === 'IN'
        ? this.service.increase(id, input)
        : type === 'OUT'
          ? this.service.decrease(id, input)
          : this.service.adjust(id, quantity, input.note);

    request.subscribe({
      next: (movement) => {
        this.message.success(
          `${movement.product.name}: stok ${movement.previousStock} → ${movement.newStock}`,
        );
        this.saving.set(false);
        this.modalOpen.set(false);
        this.list.setQuery({ page: 1 });
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }
}
