import { Injectable } from '@angular/core';
import { CrudService } from '../../core/http/crud.service';
import { Category, CategoryInput } from './category.models';

/** Kategori endpoint'leri: liste, detay, ekleme, güncelleme, silme */
@Injectable({ providedIn: 'root' })
export class CategoriesService extends CrudService<Category, CategoryInput> {
  protected readonly url = '/api/categories';
}
