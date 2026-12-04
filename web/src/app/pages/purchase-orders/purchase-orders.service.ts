import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ListSource } from '../../core/http/crud.service';
import { Paginated, toParams } from '../../core/http/paginated';
import {
  OrderStatus,
  PurchaseOrder,
  PurchaseOrderDetail,
  PurchaseOrderInput,
  PurchaseOrderQuery,
} from './purchase-order.models';

const URL = '/api/purchase-orders';

/** Satın alma siparişi endpoint'leri */
@Injectable({ providedIn: 'root' })
export class PurchaseOrdersService implements ListSource<PurchaseOrder, PurchaseOrderQuery> {
  private readonly http = inject(HttpClient);

  list(query: PurchaseOrderQuery): Observable<Paginated<PurchaseOrder>> {
    return this.http.get<Paginated<PurchaseOrder>>(URL, { params: toParams(query) });
  }

  get(id: number): Observable<PurchaseOrderDetail> {
    return this.http.get<PurchaseOrderDetail>(`${URL}/${id}`);
  }

  create(input: PurchaseOrderInput): Observable<PurchaseOrderDetail> {
    return this.http.post<PurchaseOrderDetail>(URL, input);
  }

  /** Durum değiştirme. RECEIVED olunca backend stokları otomatik artırır. */
  updateStatus(id: number, status: OrderStatus): Observable<PurchaseOrderDetail> {
    return this.http.put<PurchaseOrderDetail>(`${URL}/${id}/status`, { status });
  }
}
