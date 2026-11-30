import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { Paginated } from './paginated';

/** Backend'in tek istekte verdiği en fazla kayıt (PaginationQueryDto: limit ≤ 100) */
export const MAX_LIMIT = 100;

export function fetchAll<T>(
  fetchPage: (page: number, limit: number) => Observable<Paginated<T>>,
): Observable<T[]> {
  return fetchPage(1, MAX_LIMIT).pipe(
    switchMap((first) => {
      const rest = Array.from({ length: first.meta.totalPages - 1 }, (_, i) =>
        fetchPage(i + 2, MAX_LIMIT),
      );
      if (rest.length === 0) return of(first.data);
      return forkJoin(rest).pipe(map((pages) => [first.data, ...pages.map((p) => p.data)].flat()));
    }),
  );
}
