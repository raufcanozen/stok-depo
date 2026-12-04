import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ListQuery, Paginated, toParams } from './paginated';

/** Sayfalı liste veren her kaynak (liste sayfaları yalnızca buna bağlıdır) */
export interface ListSource<T, Q extends ListQuery = ListQuery> {
  list(query: Q): Observable<Paginated<T>>;
}

/**
 * Standart REST kaynağı: liste, detay, ekleme, güncelleme (PUT), silme.
 * Alt sınıf yalnızca adresini verir; farklı davranış gerekiyorsa metodu ezer.
 * Bu beşini birden desteklemeyen kaynaklar (kullanıcılar, siparişler) bu sınıfı kullanmaz.
 */
export abstract class CrudService<
  T,
  CreateInput,
  UpdateInput = CreateInput,
  Q extends ListQuery = ListQuery,
> implements ListSource<T, Q> {
  protected readonly http = inject(HttpClient);
  /** Kaynağın adresi, ör. '/api/categories' */
  protected abstract readonly url: string;

  list(query: Q): Observable<Paginated<T>> {
    return this.http.get<Paginated<T>>(this.url, { params: toParams(query) });
  }

  get(id: number): Observable<T> {
    return this.http.get<T>(`${this.url}/${id}`);
  }

  create(input: CreateInput): Observable<T> {
    return this.http.post<T>(this.url, input);
  }

  update(id: number, input: UpdateInput): Observable<T> {
    return this.http.put<T>(`${this.url}/${id}`, input);
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
