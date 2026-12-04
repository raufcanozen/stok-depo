import { Injectable } from '@angular/core';
import { CrudService } from '../../core/http/crud.service';
import { Supplier, SupplierInput } from './supplier.models';

/** Tedarikçi endpoint'leri: liste, detay, ekleme, güncelleme, silme */
@Injectable({ providedIn: 'root' })
export class SuppliersService extends CrudService<Supplier, SupplierInput> {
  protected readonly url = '/api/suppliers';
}
