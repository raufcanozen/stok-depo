import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Actor } from '../auth/auth.types.js';
import type { Paginated } from '../common/dto/paginated-response.dto.js';
import { toOrderBy, toPaginated, toSkipTake } from '../common/utils/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { MovementType, PurchaseOrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StockLedgerService } from '../stock-movements/stock-ledger.service.js';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto.js';
import { PurchaseOrderQueryDto } from './dto/purchase-order-query.dto.js';
import {
  PurchaseOrderDetailResponseDto,
  PurchaseOrderResponseDto,
} from './dto/purchase-order-response.dto.js';
import { UpdatePurchaseOrderStatusDto } from './dto/update-purchase-order-status.dto.js';
import { assertRoleCanSetStatus, assertTransition } from './order-status.policy.js';

/** Veritabanındaki Decimal(12,2) sütununa sığacak en büyük tutar */
const MAX_TOTAL = new Prisma.Decimal('9999999999.99');

const listInclude = {
  supplier: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.PurchaseOrderInclude;

const detailInclude = {
  ...listInclude,
  items: {
    include: { product: { select: { id: true, name: true, sku: true } } },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.PurchaseOrderInclude;

type OrderWithList = Prisma.PurchaseOrderGetPayload<{ include: typeof listInclude }>;
type OrderWithDetail = Prisma.PurchaseOrderGetPayload<{ include: typeof detailInclude }>;

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
  ) {}

  async findAll(query: PurchaseOrderQueryDto): Promise<Paginated<PurchaseOrderResponseDto>> {
    const where: Prisma.PurchaseOrderWhereInput = {
      status: query.status,
      supplierId: query.supplierId,
      // Sipariş numarasında veya tedarikçi adında arama
      OR: query.search
        ? [
            { orderNumber: { contains: query.search, mode: 'insensitive' } },
            { supplier: { name: { contains: query.search, mode: 'insensitive' } } },
          ]
        : undefined,
    };

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.findMany({
        where,
        include: listInclude,
        orderBy: toOrderBy(query),
        ...toSkipTake(query),
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);

    return toPaginated(orders.map(toListResponse), total, query);
  }

  async findOne(id: number): Promise<PurchaseOrderDetailResponseDto> {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!order) {
      throw new NotFoundException(`${id} numaralı sipariş bulunamadı`);
    }
    return toDetailResponse(order);
  }

  async create(dto: CreatePurchaseOrderDto, userId: number): Promise<PurchaseOrderDetailResponseDto> {
    // Toplamı sunucu hesaplar (istemciye güvenilmez). Decimal: 0.1 + 0.2 = 0.3 tam çıkar.
    const totalAmount = dto.items.reduce(
      (sum, item) => sum.plus(new Prisma.Decimal(item.unitPrice).times(item.quantity)),
      new Prisma.Decimal(0),
    );
    if (totalAmount.greaterThan(MAX_TOTAL)) {
      throw new BadRequestException('Sipariş toplamı çok büyük; siparişi bölün');
    }

    await this.assertNotArchived(dto);

    const id = await this.nextOrderId();
    const order = await this.prisma.purchaseOrder.create({
      data: {
        id,
        orderNumber: `PO-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`,
        supplierId: dto.supplierId,
        createdById: userId,
        totalAmount,
        expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : undefined,
        note: dto.note,
        items: { create: dto.items },
      },
      include: detailInclude,
    });
    return toDetailResponse(order);
  }

  /** Arşivlenen tedarikçiye veya arşivlenen ürünle yeni sipariş açılamaz */
  private async assertNotArchived(dto: CreatePurchaseOrderDto): Promise<void> {
    const archived = { not: null };
    const [supplier, products] = await this.prisma.$transaction([
      this.prisma.supplier.count({ where: { id: dto.supplierId, deletedAt: archived } }),
      this.prisma.product.count({
        where: { id: { in: dto.items.map((i) => i.productId) }, deletedAt: archived },
      }),
    ]);
    if (supplier > 0) {
      throw new BadRequestException('Bu tedarikçi silinmiş; yeni sipariş açılamaz');
    }
    if (products > 0) {
      throw new BadRequestException('Siparişteki ürünlerden biri silinmiş; yeni sipariş açılamaz');
    }
  }

  async updateStatus(
    id: number,
    dto: UpdatePurchaseOrderStatusDto,
    user: Actor,
  ): Promise<PurchaseOrderDetailResponseDto> {
    assertRoleCanSetStatus(user.role, dto.status);

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findUnique({
        where: { id },
        select: { status: true, orderNumber: true, items: true },
      });
      if (!order) {
        throw new NotFoundException(`${id} numaralı sipariş bulunamadı`);
      }

      assertTransition(order.status, dto.status);

      // Durum "hâlâ okuduğumuz değer" ise güncellenir. Aynı anda iki kişi teslim alırsa
      // ikincisinde koşul tutmaz (count = 0) ve stok iki kez artmaz.
      const { count } = await tx.purchaseOrder.updateMany({
        where: { id, status: order.status },
        data: {
          status: dto.status,
          receivedAt: dto.status === PurchaseOrderStatus.RECEIVED ? new Date() : undefined,
        },
      });
      if (count === 0) {
        throw new ConflictException('Siparişin durumu bu sırada değişti. Sayfayı yenileyip tekrar deneyin.');
      }

      if (dto.status === PurchaseOrderStatus.RECEIVED) {
        // Her kalem stoğa giriş olarak işlenir; siparişle aynı transaction'da
        for (const item of order.items) {
          await this.ledger.change(tx, item.productId, MovementType.IN, item.quantity, {
            userId: user.id,
            purchaseOrderId: id,
            note: `${order.orderNumber} siparişi teslim alındı`,
          });
        }
      }

      const updated = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: detailInclude,
      });
      return toDetailResponse(updated);
    });
  }

  private async nextOrderId(): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ id: bigint }[]>`
      SELECT nextval(pg_get_serial_sequence('purchase_orders', 'id')) AS id`;
    return Number(row.id);
  }
}

function toListResponse({ _count, ...order }: OrderWithList): PurchaseOrderResponseDto {
  return {
    ...order,
    totalAmount: order.totalAmount.toNumber(),
    // @db.Date sütunu: saat kısmı anlamsız, yalnızca "YYYY-MM-DD" döndür
    expectedDate: order.expectedDate ? order.expectedDate.toISOString().slice(0, 10) : null,
    itemCount: _count.items,
  };
}

function toDetailResponse({ items, ...order }: OrderWithDetail): PurchaseOrderDetailResponseDto {
  return {
    ...toListResponse(order),
    items: items.map((item) => ({
      id: item.id,
      productId: item.productId,
      product: item.product,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toNumber(),
      lineTotal: item.unitPrice.times(item.quantity).toNumber(),
    })),
  };
}
