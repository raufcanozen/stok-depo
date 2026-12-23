import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { MovementType } from '../generated/prisma/enums.js';
import { StockMovementResponseDto } from './dto/stock-movement-response.dto.js';

/** Her hareketle birlikte ürün, kullanıcı ve (varsa) sipariş bilgisini getir */
export const movementRelations = {
  product: { select: { id: true, name: true, sku: true } },
  user: { select: { id: true, name: true } },
  purchaseOrder: { select: { id: true, orderNumber: true } },
} satisfies Prisma.StockMovementInclude;

/** Hareketin kimin tarafından, hangi açıklamayla (ve varsa hangi siparişle) yapıldığı */
export interface MovementContext {
  userId: number;
  note?: string;
  purchaseOrderId?: number;
}

/**
 * Stoğu değiştiren TEK yer. Her değişiklik bir stok hareketiyle birlikte yazılır,
 * stok hiçbir zaman eksiye düşmez. Metotlar çağıranın açtığı transaction içinde çalışır;
 * böylece sipariş teslimi gibi işlemler stok değişikliğiyle birlikte ya hep ya hiç olur.
 */
@Injectable()
export class StockLedgerService {
  /** Giriş (IN) veya çıkış (OUT) */
  async change(
    tx: Prisma.TransactionClient,
    productId: number,
    type: typeof MovementType.IN | typeof MovementType.OUT,
    quantity: number,
    context: MovementContext,
  ): Promise<StockMovementResponseDto> {
    const delta = type === MovementType.IN ? quantity : -quantity;

    // 1) Atomik güncelleme. Azaltmada koşul "stok yeterliyse": kontrol ve güncelleme
    //    aynı SQL cümlesinde olduğu için aynı anda gelen iki istek stoğu eksiye düşüremez.
    const { count } = await tx.product.updateMany({
      where: {
        id: productId,
        deletedAt: null, // arşivlenen ürünün stoğu değişmez
        stock: type === MovementType.OUT ? { gte: quantity } : undefined,
      },
      data: { stock: { increment: delta } },
    });

    // 2) Hiçbir satır güncellenmediyse: ürün yok ya da stok yetersiz
    if (count === 0) {
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        select: { stock: true },
      });
      if (!product) {
        throw new NotFoundException(`${productId} numaralı ürün bulunamadı`);
      }
      throw new ConflictException(
        `Yetersiz stok: mevcut ${product.stock}, çıkarılmak istenen ${quantity}`,
      );
    }

    // 3) Güncel stoğu oku ve hareketi kaydet. Satır bu transaction tarafından kilitli
    //    olduğu için okunan değer bizim güncellememizin sonucudur.
    const { stock: newStock } = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      select: { stock: true },
    });

    return this.record(tx, productId, type, quantity, newStock - delta, newStock, context);
  }

  /** Sayım düzeltmesi: stok sayılan değere eşitlenir */
  async adjust(
    tx: Prisma.TransactionClient,
    productId: number,
    countedStock: number,
    context: MovementContext,
  ): Promise<StockMovementResponseDto> {
    const product = await tx.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { stock: true },
    });
    if (!product) {
      throw new NotFoundException(`${productId} numaralı ürün bulunamadı`);
    }
    if (product.stock === countedStock) {
      throw new BadRequestException(`Stok zaten ${countedStock}; düzeltme gerekmiyor`);
    }

    // Okuduğumuz değer hâlâ geçerliyse güncelle; arada başka biri değiştirdiyse vazgeç
    const { count } = await tx.product.updateMany({
      where: { id: productId, stock: product.stock },
      data: { stock: countedStock },
    });
    if (count === 0) {
      throw new ConflictException('Stok bu sırada değişti. Güncel stoğa bakıp tekrar deneyin.');
    }

    return this.record(
      tx,
      productId,
      MovementType.ADJUSTMENT,
      Math.abs(countedStock - product.stock),
      product.stock,
      countedStock,
      context,
    );
  }

  private record(
    tx: Prisma.TransactionClient,
    productId: number,
    type: MovementType,
    quantity: number,
    previousStock: number,
    newStock: number,
    { userId, note, purchaseOrderId }: MovementContext,
  ): Promise<StockMovementResponseDto> {
    return tx.stockMovement.create({
      data: { productId, userId, purchaseOrderId, type, quantity, previousStock, newStock, note },
      include: movementRelations,
    });
  }
}
