import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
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
import { ExportFormat, exportTable } from '../../core/export/export';
import { localDate } from '../../core/format/date';
import { errorMessage } from '../../core/http/api-error';
import { fetchAll } from '../../core/http/fetch-all';
import { lastListParams } from '../../core/http/list-state';
import { ExportMenu } from '../../shared/export-menu/export-menu';
import { Product } from '../products/product.models';
import { ProductsService } from '../products/products.service';
import { Warehouse } from '../warehouses/warehouse.models';
import { WarehousesService } from '../warehouses/warehouses.service';

/** Doluluk bu oranı geçince uyarı rengiyle gösterilir (%) */
const NEARLY_FULL = 80;

/**
 * Depo detayı (/warehouses/:id): bilgiler, doluluk oranı ve depodaki ürünler.
 * Veriler mevcut GET /api/warehouses/:id ve GET /api/products?warehouseId= ile alınır.
 * Doluluk = depodaki toplam stok / kapasite.
 */
@Component({
  selector: 'app-warehouse-detail',
  imports: [
    CurrencyPipe,
    DecimalPipe,
    RouterLink,
    NzButtonModule,
    NzDescriptionsModule,
    NzIconModule,
    NzResultModule,
    NzSpinModule,
    NzTableModule,
    ExportMenu,
  ],
  templateUrl: './warehouse-detail.html',
  styleUrls: ['../../shared/styles/detail-page.css', './warehouse-detail.css'],
})
export class WarehouseDetail {
  private readonly warehouses = inject(WarehousesService);
  private readonly products = inject(ProductsService);
  private readonly message = inject(NzMessageService);
  /** "Geri" linki listeye son bırakılan sayfa ve filtrelerle döner */
  protected readonly backParams = lastListParams('/warehouses');

  /** Adres çubuğundaki id (/warehouses/5 → 5) */
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly warehouse = signal<Warehouse | null>(null);
  protected readonly productList = signal<Product[]>([]);
  protected readonly notFound = signal(false);

  protected readonly totalStock = computed(() =>
    this.productList().reduce((sum, p) => sum + p.stock, 0),
  );
  protected readonly stockValue = computed(() =>
    this.productList().reduce((sum, p) => sum + p.stock * p.price, 0),
  );
  protected readonly lowStockCount = computed(
    () => this.productList().filter((p) => this.isLowStock(p)).length,
  );

  /** Doluluk yüzdesi; kapasite girilmemişse null */
  protected readonly occupancy = computed(() => {
    const capacity = this.warehouse()?.capacity;
    return capacity ? Math.round((this.totalStock() / capacity) * 100) : null;
  });
  protected readonly nearlyFull = computed(() => (this.occupancy() ?? 0) >= NEARLY_FULL);
  /** Kalan yer (adet); kapasite aşıldıysa 0 */
  protected readonly freeSpace = computed(() => {
    const capacity = this.warehouse()?.capacity;
    return capacity ? Math.max(0, capacity - this.totalStock()) : null;
  });

  constructor() {
    forkJoin([
      this.warehouses.get(this.id),
      fetchAll((page, limit) =>
        this.products.list({ page, limit, warehouseId: this.id, sortBy: 'name', order: 'asc' }),
      ),
    ]).subscribe({
      next: ([warehouse, products]) => {
        this.warehouse.set(warehouse);
        this.productList.set(products);
      },
      error: (err: unknown) => {
        // Olmayan depo veya /warehouses/abc gibi bir adres
        if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400)) {
          this.notFound.set(true);
        } else {
          this.message.error(errorMessage(err));
        }
      },
    });
  }

  /** Stok kritik seviyede veya altında mı? (backend'deki lowStock filtresiyle aynı kural) */
  protected isLowStock(product: Product): boolean {
    return product.stock <= product.criticalStock;
  }

  // ---- Depo stok raporu (CSV, Excel, PDF) ----
  protected readonly exporting = signal(false);

  protected exportList(format: ExportFormat): void {
    const warehouse = this.warehouse();
    if (!warehouse) return;
    this.exporting.set(true);
    exportTable(format, {
      fileName: `depo-${warehouse.id}-stok-${localDate()}`,
      title: `${warehouse.name} stok raporu`,
      headers: ['SKU', 'Ad', 'Kategori', 'Stok', 'Kritik stok', 'Birim fiyat', 'Stok değeri'],
      rows: this.productList().map((p) => [
        p.sku,
        p.name,
        p.category.name,
        p.stock,
        p.criticalStock,
        p.price,
        Math.round(p.stock * p.price * 100) / 100,
      ]),
    })
      .catch(() => this.message.error('Dosya oluşturulamadı'))
      .finally(() => this.exporting.set(false));
  }
}
