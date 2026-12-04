import { Injectable } from '@angular/core';
import { CrudService } from '../../core/http/crud.service';
import { Product, ProductInput, ProductQuery } from './product.models';

/**
 * Ürün endpoint'leri. Güncellemede stok gönderilmez:
 * stok yalnızca stok hareketleriyle değişir.
 */
@Injectable({ providedIn: 'root' })
export class ProductsService extends CrudService<
  Product,
  ProductInput,
  Omit<ProductInput, 'stock'>,
  ProductQuery
> {
  protected readonly url = '/api/products';
}
