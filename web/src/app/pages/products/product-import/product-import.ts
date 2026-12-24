import { Component, DestroyRef, computed, inject, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, concatMap, forkJoin, from, map, of, switchMap } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTableModule } from 'ng-zorro-antd/table';
import { downloadCsv, parseCsv, readTextFile } from '../../../core/export/csv';
import { errorMessage } from '../../../core/http/api-error';
import { fetchAll } from '../../../core/http/fetch-all';
import { CategoriesService } from '../../categories/categories.service';
import { WarehousesService } from '../../warehouses/warehouses.service';
import { ProductsService } from '../products.service';
import {
  IMPORT_HEADERS,
  ImportRow,
  MAX_IMPORT_ROWS,
  buildImportRows,
  normalizeName,
} from './product-import.parser';
import { CapacityCheck } from '../../warehouses/capacity-check';

/** Seçilebilecek en büyük dosya */
const MAX_FILE_BYTES = 1_000_000;

type Phase = 'select' | 'preview' | 'importing' | 'done';

/** Satırın eklenememe nedeni. 409: aynı SKU'lu ürün zaten kayıtlı. */
function importError(err: unknown): string {
  if (err instanceof HttpErrorResponse && err.status === 409)
    return 'Bu SKU ile kayıtlı bir ürün zaten var';
  return errorMessage(err);
}

@Component({
  selector: 'app-product-import',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzModalModule,
    NzProgressModule,
    NzTableModule,
  ],
  templateUrl: './product-import.html',
  providers: [CapacityCheck],
  styleUrl: './product-import.css',
})
export class ProductImport {
  private readonly products = inject(ProductsService);
  private readonly categories = inject(CategoriesService);
  private readonly warehouses = inject(WarehousesService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly capacity = inject(CapacityCheck);

  /** Pencere açık mı? Üst bileşenle iki yönlü bağlanır: [(open)] */
  readonly open = model(false);
  /** En az bir ürün eklendiğinde haber verir (ürün listesi yenilensin) */
  readonly imported = output<void>();

  protected readonly maxRows = MAX_IMPORT_ROWS;
  protected readonly phase = signal<Phase>('select');
  protected readonly reading = signal(false);
  protected readonly fileName = signal('');
  protected readonly fileError = signal<string | null>(null);
  protected readonly rows = signal<ImportRow[]>([]);

  /** İçe aktarma sırasında: gönderilecek ve gönderilmiş satır sayısı */
  protected readonly toSend = signal(0);
  protected readonly processed = signal(0);
  protected readonly percent = computed(() =>
    this.toSend() ? Math.round((this.processed() / this.toSend()) * 100) : 0,
  );

  protected readonly readyCount = computed(() => this.countOf('ready'));
  protected readonly invalidCount = computed(() => this.countOf('invalid'));
  protected readonly createdCount = computed(() => this.countOf('created'));
  protected readonly failedCount = computed(() => this.countOf('failed'));

  private countOf(status: ImportRow['status']): number {
    return this.rows().filter((r) => r.status === status).length;
  }

  /** Kategori ve depo adlarını id'ye çeviren tablolar (ad küçük harfe çevrilerek) */
  private lookups() {
    const all = (page: number, limit: number) => ({
      page,
      limit,
      sortBy: 'name',
      order: 'asc' as const,
    });
    const toMap = (items: { id: number; name: string }[]) =>
      new Map(items.map((i) => [normalizeName(i.name), i.id]));
    return forkJoin([
      fetchAll((page, limit) => this.categories.list(all(page, limit))),
      fetchAll((page, limit) => this.warehouses.list(all(page, limit))),
    ]).pipe(map(([c, w]) => [toMap(c), toMap(w)] as const));
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // aynı dosya tekrar seçilebilsin
    if (!file) return;

    this.fileError.set(null);
    if (file.size > MAX_FILE_BYTES) {
      this.fileError.set('Dosya en fazla 1 MB olabilir.');
      return;
    }

    this.reading.set(true);
    from(readTextFile(file))
      .pipe(
        switchMap((text) =>
          this.lookups().pipe(map(([c, w]) => buildImportRows(parseCsv(text), c, w))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ rows, error }) => {
          this.reading.set(false);
          if (error) {
            this.fileError.set(error);
            return;
          }
          this.fileName.set(file.name);
          this.rows.set(rows);
          this.phase.set('preview');
        },
        error: (err: unknown) => {
          this.reading.set(false);
          this.fileError.set(errorMessage(err));
        },
      });
  }

  /** Geçerli satırları sırayla gönderir; bir satırın hatası diğerlerini durdurmaz */
  protected startImport(): void {
    const ready = this.rows().filter((r) => r.status === 'ready');
    if (ready.length === 0) return;

    // Başlangıç stokları depo kapasitesini aşacaksa önce sorulur
    const additions = ready.map((r) => ({
      warehouseId: r.input!.warehouseId,
      quantity: r.input!.stock ?? 0,
    }));
    this.capacity.confirm(additions).subscribe((ok) => {
      if (ok) this.send(ready);
    });
  }

  private send(ready: ImportRow[]): void {
    this.toSend.set(ready.length);
    this.processed.set(0);
    this.phase.set('importing');

    from(ready)
      .pipe(
        concatMap((row) =>
          this.products.create(row.input!).pipe(
            map(() => ({ line: row.line, ok: true, message: undefined as string | undefined })),
            catchError((err: unknown) =>
              of({ line: row.line, ok: false, message: importError(err) }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.update((rows) =>
            rows.map((r) =>
              r.line === result.line
                ? { ...r, status: result.ok ? 'created' : 'failed', message: result.message }
                : r,
            ),
          );
          this.processed.update((n) => n + 1);
        },
        complete: () => {
          this.phase.set('done');
          const created = this.createdCount();
          if (created > 0) {
            this.imported.emit();
            this.message.success(`${created} ürün eklendi`);
          }
        },
      });
  }

  /** Eklenemeyen satırları, hata nedeniyle birlikte düzeltip tekrar yüklemek için indirir */
  protected downloadErrors(): void {
    const failed = this.rows().filter((r) => r.status === 'invalid' || r.status === 'failed');
    downloadCsv(
      'urun-ice-aktarma-hatalari.csv',
      [...IMPORT_HEADERS, 'Hata'],
      failed.map((r) => [
        r.sku,
        r.name,
        r.category,
        r.warehouse,
        r.stock,
        r.criticalStock,
        r.price,
        r.description,
        r.message ?? r.errors.join('; '),
      ]),
    );
  }

  /** Başlıkları ve uygulamadaki ilk kategori/depo adıyla bir örnek satırı olan dosyayı indirir */
  protected downloadTemplate(): void {
    const first = { page: 1, limit: 1, sortBy: 'name', order: 'asc' as const };
    forkJoin([this.categories.list(first), this.warehouses.list(first)]).subscribe({
      next: ([c, w]) =>
        downloadCsv(
          'urun-sablonu.csv',
          [...IMPORT_HEADERS],
          [
            [
              'ORNEK-001',
              'Örnek ürün',
              c.data[0]?.name ?? 'Kategori adı',
              w.data[0]?.name ?? 'Depo adı',
              10,
              2,
              149.9,
              'İsteğe bağlı açıklama',
            ],
          ],
        ),
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }

  /** Başa dön: yeni dosya seçilebilir */
  protected reset(): void {
    this.phase.set('select');
    this.rows.set([]);
    this.fileName.set('');
    this.fileError.set(null);
  }

  protected close(): void {
    if (this.phase() === 'importing') return; // gönderim bitmeden kapatılamaz
    this.open.set(false);
    this.reset();
  }
}
