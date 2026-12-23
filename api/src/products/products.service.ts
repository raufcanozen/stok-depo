import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Paginated } from '../common/dto/paginated-response.dto.js';
import { toOrderBy, toPaginated, toSkipTake } from '../common/utils/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { MovementType, PurchaseOrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StockLedgerService } from '../stock-movements/stock-ledger.service.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ProductQueryDto } from './dto/product-query.dto.js';
import { ProductResponseDto } from './dto/product-response.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';

/** Her sorguda kategori ve depo adını da getir */
const withRelations = {
  category: { select: { id: true, name: true } },
  warehouse: { select: { id: true, name: true } },
} satisfies Prisma.ProductInclude;
type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof withRelations }>;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
  ) {}

  async findAll(query: ProductQueryDto): Promise<Paginated<ProductResponseDto>> {
    const { fields } = this.prisma.product;
    // Gönderilmeyen filtre undefined kalır; Prisma undefined olan koşulları yok sayar
    const where: Prisma.ProductWhereInput = {
      deletedAt: null, // arşivlenen ürünler listelenmez
      categoryId: query.categoryId,
      warehouseId: query.warehouseId,
      // İki sütunu karşılaştırma: stock <= criticalStock (veya >)
      stock:
        query.lowStock === undefined
          ? undefined
          : query.lowStock
            ? { lte: fields.criticalStock }
            : { gt: fields.criticalStock },
      OR: query.search
        ? [
            { name: { contains: query.search, mode: 'insensitive' } },
            { sku: { contains: query.search, mode: 'insensitive' } },
          ]
        : undefined,
    };

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: withRelations,
        orderBy: toOrderBy(query),
        ...toSkipTake(query),
      }),
      this.prisma.product.count({ where }),
    ]);

    return toPaginated(products.map(toResponse), total, query);
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: withRelations,
    });
    if (!product) {
      throw new NotFoundException(`${id} numaralı ürün bulunamadı`);
    }
    return toResponse(product);
  }
  async create(dto: CreateProductDto, userId: number): Promise<ProductResponseDto> {
    const { stock = 0, ...data } = dto;
    const product = await this.prisma.$transaction(async (tx) => {
      const { id } = await tx.product.create({ data: { ...data, stock: 0 } });
      if (stock > 0) {
        await this.ledger.change(tx, id, MovementType.IN, stock, {
          userId,
          note: 'Başlangıç stoğu',
        });
      }
      return tx.product.findUniqueOrThrow({ where: { id }, include: withRelations });
    });
    return toResponse(product);
  }

  async update(id: number, dto: UpdateProductDto): Promise<ProductResponseDto> {
    await this.findOne(id); // yoksa anlaşılır bir 404 mesajı
    const product = await this.prisma.product.update({
      where: { id },
      data: dto,
      include: withRelations,
    });
    return toResponse(product);
  }

  /**
   * Geçmişi olmayan ürün tamamen silinir. Stok hareketi veya sipariş kalemi olan ürün
   * arşivlenir: listelerden kalkar, geçmiş kayıtlarda adıyla görünmeye devam eder.
   * Açık (bekleyen/onaylı) bir siparişteki ürün, sipariş teslim alınabilsin diye silinmez.
   */
  async remove(id: number): Promise<void> {
    const product = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      select: { _count: { select: { stockMovements: true, purchaseOrderItems: true } } },
    });
    if (!product) {
      throw new NotFoundException(`${id} numaralı ürün bulunamadı`);
    }

    const openOrders = await this.prisma.purchaseOrder.count({
      where: {
        status: { in: [PurchaseOrderStatus.PENDING, PurchaseOrderStatus.APPROVED] },
        items: { some: { productId: id } },
      },
    });
    if (openOrders > 0) {
      throw new ConflictException(
        `Bu ürün ${openOrders} açık siparişte var. Siparişler teslim alınmadan veya iptal edilmeden silinemez.`,
      );
    }

    const { stockMovements, purchaseOrderItems } = product._count;
    if (stockMovements === 0 && purchaseOrderItems === 0) {
      await this.prisma.product.delete({ where: { id } });
      return;
    }
    await this.prisma.product.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}

/** Prisma Decimal tipini JSON'da sayı olarak döndür: "349.9" yerine 349.9 */
function toResponse(product: ProductWithRelations): ProductResponseDto {
  return { ...product, price: product.price.toNumber() };
}