import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule, NzSelectOptionInterface } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { AuthService } from '../../core/auth/auth.service';
import { ExportFormat, exportTable } from '../../core/export/export';
import { localDate } from '../../core/format/date';
import { errorMessage } from '../../core/http/api-error';
import { fetchAll } from '../../core/http/fetch-all';
import { revealErrors } from '../../core/forms/reveal-errors';
import { listPage } from '../../core/http/list-page';
import { ExportMenu } from '../../shared/export-menu/export-menu';
import { PageHeader } from '../../shared/page-header/page-header';
import { SearchInput } from '../../shared/search-input/search-input';
import { CategoriesService } from '../categories/categories.service';
import { WarehousesService } from '../warehouses/warehouses.service';
import { Product, ProductQuery } from './product.models';
import { ProductsService } from './products.service';
import { ProductImport } from './product-import/product-import';
import { CapacityCheck } from '../warehouses/capacity-check';

/** Backend'deki SKU kuralı: büyük harf/rakam blokları, aralarında tek tire (ör. MOUSE-001) */
const SKU_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

@Component({
  selector: 'app-products',
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzCheckboxModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    ExportMenu,
    PageHeader,
    ProductImport,
    SearchInput,
  ],
  templateUrl: './products.html',
  providers: [CapacityCheck],
  styleUrl: './products.css',
})
export class Products {
  private readonly service = inject(ProductsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly warehousesService = inject(WarehousesService);
  private readonly message = inject(NzMessageService);
  private readonly capacity = inject(CapacityCheck);
  protected readonly auth = inject(AuthService);

  // Yetkiler: core/auth/permissions.ts
  protected readonly canEdit = this.auth.can('catalog.edit');
  protected readonly canDelete = this.auth.can('catalog.delete');

  /** Filtre ve formdaki açılır listelerin seçenekleri */
  protected readonly categoryOptions = signal<NzSelectOptionInterface[]>([]);
  protected readonly warehouseOptions = signal<NzSelectOptionInterface[]>([]);

  // ---- Liste ----
  protected readonly list = listPage<Product, ProductQuery>((query) => this.service.list(query), {
    page: 1,
    limit: 10,
    sortBy: 'createdAt',
    order: 'desc',
  });

  constructor() {
    this.loadOptions();
  }

  /** Kategori ve depoları açılır listeler için bir kez yükler (backend en fazla 100 kayıt verir) */
  private loadOptions(): void {
    const all = { page: 1, limit: 100, sortBy: 'name', order: 'asc' as const };
    forkJoin([this.categoriesService.list(all), this.warehousesService.list(all)]).subscribe({
      next: ([categories, warehouses]) => {
        this.categoryOptions.set(categories.data.map((c) => ({ label: c.name, value: c.id })));
        this.warehouseOptions.set(warehouses.data.map((w) => ({ label: w.name, value: w.id })));
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  /** Filtre değişince ilk sayfaya dönülür. Seçim temizlenirse değer null gelir. */
  protected onCategoryFilter(categoryId: number | null): void {
    this.list.setQuery({ categoryId: categoryId ?? undefined, page: 1 });
  }

  protected onWarehouseFilter(warehouseId: number | null): void {
    this.list.setQuery({ warehouseId: warehouseId ?? undefined, page: 1 });
  }

  protected onLowStockFilter(checked: boolean): void {
    this.list.setQuery({ lowStock: checked || undefined, page: 1 });
  }

  protected readonly importOpen = signal(false);

  // ---- Dışa aktarma (CSV, Excel, PDF) ----
  protected readonly exporting = signal(false);

  /** Mevcut arama, filtre ve sıralamayla tüm sayfaları çekip seçilen biçimde indirir */
  protected exportList(format: ExportFormat): void {
    this.exporting.set(true);
    fetchAll((page, limit) => this.service.list({ ...this.list.query(), page, limit })).subscribe({
      next: (products) => {
        exportTable(format, {
          fileName: `urunler-${localDate()}`,
          title: 'Ürünler',
          // CSV başlıkları içe aktarma şablonuyla uyumlu (product-import.parser.ts)
          headers: [
            'SKU',
            'Ad',
            'Kategori',
            'Depo',
            'Stok',
            'Kritik stok',
            'Birim fiyat',
            'Stok değeri',
          ],
          rows: products.map((p) => [
            p.sku,
            p.name,
            p.category.name,
            p.warehouse.name,
            p.stock,
            p.criticalStock,
            p.price,
            Math.round(p.stock * p.price * 100) / 100,
          ]),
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

  /** Stok kritik seviyede veya altında mı? (backend'deki lowStock filtresiyle aynı kural) */
  protected isLowStock(product: Product): boolean {
    return product.stock <= product.criticalStock;
  }

  // ---- Ekleme / düzenleme penceresi ----
  protected readonly modalOpen = signal(false);
  protected readonly editing = signal<Product | null>(null);
  protected readonly saving = signal(false);

  // Kurallar backend'deki CreateProductDto ile aynı
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    sku: ['', [Validators.required, Validators.maxLength(50), Validators.pattern(SKU_PATTERN)]],
    description: ['', Validators.maxLength(1000)],
    categoryId: new FormControl<number | null>(null, Validators.required),
    warehouseId: new FormControl<number | null>(null, Validators.required),
    price: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(0),
      Validators.max(99999999.99),
    ]),
    criticalStock: [0, [Validators.required, Validators.min(0)]],
    stock: [0, [Validators.required, Validators.min(0)]],
  });

  protected openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.form.controls.stock.enable(); // başlangıç stoğu yalnızca eklemede girilir
    this.modalOpen.set(true);
  }

  protected openEdit(product: Product): void {
    this.editing.set(product);
    this.form.reset({
      name: product.name,
      sku: product.sku,
      description: product.description ?? '',
      categoryId: product.categoryId,
      warehouseId: product.warehouseId,
      price: product.price,
      criticalStock: product.criticalStock,
      stock: product.stock,
    });
    // Stok düzenlemede değiştirilemez; stok artırma/azaltma ile değişir
    this.form.controls.stock.disable();
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
  }

  /** SKU yazarken harfleri büyük harfe çevirir (backend de çeviriyor; kullanıcı doğrusunu görsün) */
  protected upperSku(): void {
    const control = this.form.controls.sku;
    control.setValue(control.value.toUpperCase(), { emitEvent: false });
  }

  protected save(): void {
    if (this.form.invalid) {
      revealErrors(this.form);
      return;
    }

    const value = this.form.getRawValue();
    const editing = this.editing();
    const input = {
      name: value.name.trim(),
      sku: value.sku.trim(),
      // Açıklama boşsa: eklemede hiç gönderme, düzenlemede null gönder (mevcut açıklama silinsin)
      description: value.description.trim() || (editing ? null : undefined),
      // Form geçerliyse bu alanlar dolu (Validators.required)
      categoryId: value.categoryId!,
      warehouseId: value.warehouseId!,
      price: value.price!,
      criticalStock: value.criticalStock,
    };

    // Başlangıç stoğu veya depo değişikliği hedef depoya stok ekler: kapasite aşılacaksa önce sorulur
    const added = editing
      ? editing.warehouseId === input.warehouseId
        ? 0
        : editing.stock
      : value.stock;
    this.saving.set(true);
    this.capacity.confirm([{ warehouseId: input.warehouseId, quantity: added }]).subscribe((ok) => {
      if (!ok) {
        this.saving.set(false);
        return;
      }
      const request = editing
        ? this.service.update(editing.id, input)
        : this.service.create({ ...input, stock: value.stock });
      this.submit(request, editing !== null);
    });
  }

  private submit(request: Observable<Product>, editing: boolean): void {
    request.subscribe({
      next: () => {
        this.message.success(editing ? 'Ürün güncellendi' : 'Ürün eklendi');
        this.saving.set(false);
        this.modalOpen.set(false);
        if (editing) this.list.load();
        else this.list.reloadAfterCreate();
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }

  protected remove(product: Product): void {
    this.service.remove(product.id).subscribe({
      next: () => {
        this.message.success(`"${product.name}" silindi`);
        const { page } = this.list.query();
        if (this.list.rows().length === 1 && page > 1) this.list.setQuery({ page: page - 1 });
        else this.list.load();
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }
}
