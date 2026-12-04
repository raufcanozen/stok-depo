import { DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableSortOrder } from 'ng-zorro-antd/table';
import { Observable, Subscription } from 'rxjs';
import { errorMessage } from './api-error';
import { listState } from './list-state';
import { ListQuery, Paginated } from './paginated';

/**
 * Liste sayfalarının ortak davranışı: sorgu (adres satırında), yükleme, sayfalama,
 * sıralama, arama ve silme sonrası yenileme. Sayfa yalnızca veriyi nereden alacağını
 * ve varsayılan sorguyu verir. Bileşenin alan tanımında çağrılmalıdır.
 */
export function listPage<T, Q extends ListQuery>(
  fetch: (query: Q) => Observable<Paginated<T>>,
  defaults: Q,
) {
  const message = inject(NzMessageService);
  const state = listState<Q>(defaults);
  const rows = signal<T[]>([]);
  const total = signal<number | null>(null);
  const loading = signal(false);

  /** Süren istek: yenisi başlarken iptal edilir (eski yanıt yeni sonucu ezmesin) */
  let request: Subscription | undefined;
  inject(DestroyRef).onDestroy(() => request?.unsubscribe());

  function load(): void {
    loading.set(true);
    request?.unsubscribe();
    request = fetch(state.query()).subscribe({
      next: (res) => {
        rows.set(res.data);
        total.set(res.meta.total);
        loading.set(false);
      },
      error: (err: unknown) => {
        message.error(errorMessage(err));
        loading.set(false);
      },
    });
  }

  function setQuery(change: Partial<Q>): void {
    // Sorgu aynı kaldıysa (ör. zaten 1. sayfadayken) adres değişmez; liste elle yenilenir
    if (!state.set(change)) load();
  }

  // Sorgu her değiştiğinde (filtre, sayfa, geri tuşu) liste yeniden yüklenir
  effect(() => {
    state.query();
    untracked(load);
  });

  return {
    query: state.query,
    sortOrder: state.sortOrder,
    rows: rows.asReadonly(),
    total: total.asReadonly(),
    loading: loading.asReadonly(),
    load,
    setQuery,

    onPageChange(page: number): void {
      setQuery({ page } as Partial<Q>);
    },

    onPageSizeChange(limit: number): void {
      setQuery({ limit, page: 1 } as Partial<Q>);
    },

    onSort(sortBy: string, order: NzTableSortOrder): void {
      // Başka bir sütuna geçilince eski sütun da "kaldırıldı" bildirir; onu yok say
      if (!order && state.query().sortBy !== sortBy) return;
      // Sıralama kaldırılırsa varsayılan sıralamaya dön
      setQuery(
        (order
          ? { sortBy, order: order === 'ascend' ? 'asc' : 'desc' }
          : { sortBy: defaults.sortBy, order: defaults.order }) as Partial<Q>,
      );
    },

    /** Arama kutusu yazma bittikten 300 ms sonra bildirir */
    onSearch(search: string): void {
      setQuery({ search, page: 1 } as Partial<Q>);
    },

    /** Yeni kayıt en üstte görünsün diye ilk sayfaya dönülür */
    reloadAfterCreate(): void {
      setQuery({ page: 1 } as Partial<Q>);
    },

    /** Tek bir satırı listeyi yeniden yüklemeden değiştirir (ör. aktiflik anahtarı) */
    replaceRow(isTarget: (row: T) => boolean, updated: T): void {
      rows.update((list) => list.map((row) => (isTarget(row) ? updated : row)));
    },

    /** Sayfadaki son kayıt silindiyse bir önceki sayfaya geçilir */
    reloadAfterRemove(): void {
      const { page } = state.query();
      if (rows().length === 1 && page > 1) setQuery({ page: page - 1 } as Partial<Q>);
      else load();
    },
  };
}
