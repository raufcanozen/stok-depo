import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ListSource } from '../../core/http/crud.service';
import { Paginated, toParams } from '../../core/http/paginated';
import { CreateUserInput, ManagedUser, UpdateUserInput, UserQuery } from './user.models';

const URL = '/api/users';

/** Kullanıcı yönetimi endpoint'leri (backend'de yalnızca Admin) */
@Injectable({ providedIn: 'root' })
export class UsersService implements ListSource<ManagedUser, UserQuery> {
  private readonly http = inject(HttpClient);

  list(query: UserQuery): Observable<Paginated<ManagedUser>> {
    return this.http.get<Paginated<ManagedUser>>(URL, { params: toParams(query) });
  }

  create(input: CreateUserInput): Observable<ManagedUser> {
    return this.http.post<ManagedUser>(URL, input);
  }

  update(id: number, input: UpdateUserInput): Observable<ManagedUser> {
    return this.http.patch<ManagedUser>(`${URL}/${id}`, input);
  }

  /** Admin kullanıcıya yeni şifre belirler; kullanıcının açık oturumları kapanır */
  resetPassword(id: number, newPassword: string): Observable<void> {
    return this.http.post<void>(`${URL}/${id}/reset-password`, { newPassword });
  }
}
