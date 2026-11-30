import { ListQuery } from '../../core/http/paginated';

/** Backend'deki PurchaseOrderStatus enum'ı */
export type OrderStatus = 'PENDING' | 'APPROVED' | 'RECEIVED' | 'CANCELLED';

/** Durumların arayüzdeki adı ve etiket rengi */
export const ORDER_STATUS: Record<OrderStatus, { label: string; color: string }> = {
  PENDING: { label: 'Onay bekliyor', color: 'default' },
  APPROVED: { label: 'Onaylandı', color: 'blue' },
  RECEIVED: { label: 'Teslim alındı', color: 'green' },
  CANCELLED: { label: 'İptal edildi', color: 'red' },
};

/** Backend'deki ALLOWED_TRANSITIONS ile aynı: hangi durumdan hangilerine geçilebilir */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['APPROVED', 'CANCELLED'],
  APPROVED: ['RECEIVED', 'CANCELLED'],
  RECEIVED: [],
  CANCELLED: [],
};

/** GET /api/purchase-orders yanıtındaki bir satır */
export interface PurchaseOrder {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  supplier: { id: number; name: string };
  createdBy: { id: number; name: string };
  totalAmount: number;
  itemCount: number;
  /** 'YYYY-MM-DD' */
  expectedDate: string | null;
  receivedAt: string | null;
  note: string | null;
  createdAt: string;
}

/** GET /api/purchase-orders/:id yanıtı: liste satırı + kalemler */
export interface PurchaseOrderDetail extends PurchaseOrder {
  items: {
    id: number;
    productId: number;
    product: { id: number; name: string; sku: string };
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
}

/** POST /api/purchase-orders gövdesi. Toplam tutarı backend hesaplar. */
export interface PurchaseOrderInput {
  supplierId: number;
  expectedDate?: string;
  note?: string;
  items: { productId: number; quantity: number; unitPrice: number }[];
}

/** GET /api/purchase-orders sorgusu */
export interface PurchaseOrderQuery extends ListQuery {
  status?: OrderStatus;
  supplierId?: number;
}
