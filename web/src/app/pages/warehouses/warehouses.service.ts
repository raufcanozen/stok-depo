import { Injectable } from '@angular/core';
import { CrudService } from '../../core/http/crud.service';
import { Warehouse, WarehouseInput } from './warehouse.models';

/** Depo endpoint'leri: liste, detay, ekleme, güncelleme, silme */
@Injectable({ providedIn: 'root' })
export class WarehousesService extends CrudService<Warehouse, WarehouseInput> {
  protected readonly url = '/api/warehouses';
}
