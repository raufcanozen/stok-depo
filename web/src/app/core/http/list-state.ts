import { effect, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import { NzTableSortOrder } from 'ng-zorro-antd/table';
import { ListQuery } from './paginated';

/** Her liste sayfasının son sorgusu (detaydan "geri" linki bununla aynı yere döner) */
const lastParams = new Map<string, Params>();

/** Listenin son adres parametreleri; liste hiç açılmadıysa boş */
export function lastListParams(path: string): Params {
  return lastParams.get(path) ?? {};
}

/**
 * Liste sayfasının sorgusunu (sayfa, arama, filtre, sıralama) adres satırında tutar.
 * Böylece geri tuşu, sayfa yenileme ve link paylaşma aynı listeyi açar.
 * Varsayılan değerler adrese yazılmaz. Bileşenin alan tanımında çağrılmalıdır.
 */
export function listState<T extends ListQuery>(defaults: T) {
  const router = inject(Router);
  const route = inject(ActivatedRoute);
  const path = '/' + route.snapshot.pathFromRoot.flatMap((r) => r.url.map((s) => s.path)).join('/');
  const params = toSignal(route.queryParamMap, { requireSync: true });

  // Adres değişince (geri tuşu, menü) sorgu adresten yeniden okunur
  const state = linkedSignal<T>(() => ({ ...defaults, ...fromParams(params()) }), {
    equal: (a, b) => sameQuery(a, b, defaults),
  });

  // Son durum, detay sayfalarındaki "geri" linki için saklanır
  effect(() => lastParams.set(path, toUrl(state(), defaults)));

  return {
    query: state.asReadonly(),

    /**
     * Sorguyu değiştirir ve adrese yazar. Sorgu aynı kaldıysa false döner
     * (ör. zaten 1. sayfadayken page: 1); çağıran bu durumda listeyi kendisi yeniler.
     */
    set(change: Partial<T>): boolean {
      const next = { ...state(), ...change };
      if (sameQuery(next, state(), defaults)) return false;
      state.set(next);
      // replaceUrl: her filtre değişikliği geçmişe ayrı kayıt eklemesin
      void router.navigate([], {
        relativeTo: route,
        queryParams: toUrl(next, defaults),
        replaceUrl: true,
      });
      return true;
    },

    /** Tablo başlığındaki sıralama oku */
    sortOrder(key: string): NzTableSortOrder {
      const q = state();
      if (q.sortBy !== key) return null;
      return q.order === 'asc' ? 'ascend' : 'descend';
    },
  };
}

function fromParams(map: ParamMap): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const key of map.keys) {
    const value = map.get(key)!;
    if (key === 'search') result[key] = value;
    else if (/^\d+$/.test(value)) result[key] = Number(value);
    else if (value === 'true' || value === 'false') result[key] = value === 'true';
    else result[key] = value;
  }
  return result;
}

function toUrl(query: object, defaults: object): Params {
  const base = defaults as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .filter(([key, value]) => value !== base[key])
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [key, String(value)]),
  );
}

function sameQuery(a: object, b: object, defaults: object): boolean {
  return JSON.stringify(toUrl(a, defaults)) === JSON.stringify(toUrl(b, defaults));
}
