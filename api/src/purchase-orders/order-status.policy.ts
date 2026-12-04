import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PurchaseOrderStatus, Role } from '../generated/prisma/enums.js';

/** Hangi durumdan hangi durumlara geçilebilir. RECEIVED ve CANCELLED son durumlardır. */
const ALLOWED_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  PENDING: [PurchaseOrderStatus.APPROVED, PurchaseOrderStatus.CANCELLED],
  APPROVED: [PurchaseOrderStatus.RECEIVED, PurchaseOrderStatus.CANCELLED],
  RECEIVED: [],
  CANCELLED: [],
};

/** Personel yalnızca malı teslim alabilir; onay ve iptal yöneticilerin işi */
export function assertRoleCanSetStatus(role: Role, status: PurchaseOrderStatus): void {
  if (role === Role.STAFF && status !== PurchaseOrderStatus.RECEIVED) {
    throw new ForbiddenException('Depo personeli yalnızca teslim alma (RECEIVED) yapabilir');
  }
}

/** Mevcut durumdan istenen duruma geçiş kurallara uygun mu? */
export function assertTransition(from: PurchaseOrderStatus, to: PurchaseOrderStatus): void {
  const allowed = ALLOWED_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new ConflictException(
      allowed.length
        ? `${from} durumundaki sipariş ${to} yapılamaz. İzin verilen: ${allowed.join(', ')}`
        : `${from} durumundaki siparişin durumu artık değiştirilemez`,
    );
  }
}
