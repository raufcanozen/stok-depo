import { Role } from './auth.models';

/**
 * Arayüzdeki tüm yetkiler ve bunlara sahip roller. Backend'deki @Roles kurallarıyla aynıdır;
 * bir rolün yetkisi değişirse yalnızca burası güncellenir.
 * Butonları gizlemek yalnızca kolaylıktır; asıl kontrol backend'de yapılır.
 */
export const PERMISSIONS = {
  /** Kategori, depo, tedarikçi ve ürün ekleme/düzenleme */
  'catalog.edit': ['ADMIN', 'WAREHOUSE_MANAGER'],
  /** Kategori, depo, tedarikçi ve ürün silme */
  'catalog.delete': ['ADMIN'],
  /** Stok girişi ve çıkışı */
  'stock.move': ['ADMIN', 'WAREHOUSE_MANAGER', 'STAFF'],
  /** Sayım düzeltmesi */
  'stock.adjust': ['ADMIN', 'WAREHOUSE_MANAGER'],
  /** Sipariş oluşturma, onaylama ve iptal etme */
  'orders.manage': ['ADMIN', 'WAREHOUSE_MANAGER'],
  /** Siparişi teslim alma */
  'orders.receive': ['ADMIN', 'WAREHOUSE_MANAGER', 'STAFF'],
  /** Kullanıcı yönetimi */
  'users.manage': ['ADMIN'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;
