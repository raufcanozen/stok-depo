import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Actor } from '../auth/auth.types.js';
import type { Paginated } from '../common/dto/paginated-response.dto.js';
import { toOrderBy, toPaginated, toSkipTake } from '../common/utils/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { MovementType, Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateStockMovementDto } from './dto/create-stock-movement.dto.js';
import { ProductStockResponseDto } from './dto/product-stock-response.dto.js';
import { StockChangeDto } from './dto/stock-change.dto.js';
import { StockMovementQueryDto } from './dto/stock-movement-query.dto.js';
import { StockMovementResponseDto } from './dto/stock-movement-response.dto.js';
import { movementRelations, StockLedgerService } from './stock-ledger.service.js';

/**
 * Stok hareketlerini sorgulama ve kullanıcıdan gelen stok işlemleri.
 * Stoğun kendisini yalnızca StockLedgerService değiştirir.
 */
@Injectable()
export class StockMovementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
  ) {}

  async findAll(query: StockMovementQueryDto): Promise<Paginated<StockMovementResponseDto>> {
    const startDate = query.startDate ? new Date(query.startDate) : undefined;
    const endDate = query.endDate ? new Date(query.endDate) : undefined;
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('startDate, endDate değerinden sonra olamaz');
    }

    const where: Prisma.StockMovementWhereInput = {
      productId: query.productId,
      type: query.type,
      createdAt: { gte: startDate, lte: endDate },
      // İlişkili tabloda arama: ürün adı veya SKU
      product: query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : undefined,
    };

    const [movements, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: movementRelations,
        orderBy: toOrderBy(query),
        ...toSkipTake(query),
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return toPaginated(movements, total, query);
  }

  async findOne(id: number): Promise<StockMovementResponseDto> {
    const movement = await this.prisma.stockMovement.findUnique({
      where: { id },
      include: movementRelations,
    });
    if (!movement) {
      throw new NotFoundException(`${id} numaralı stok hareketi bulunamadı`);
    }
    return movement;
  }

  async getProductStock(productId: number): Promise<ProductStockResponseDto> {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: {
        id: true,
        name: true,
        sku: true,
        stock: true,
        criticalStock: true,
        // En son hareketin yalnızca tarihini al
        stockMovements: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!product) {
      throw new NotFoundException(`${productId} numaralı ürün bulunamadı`);
    }

    const { id, name, sku, stock, criticalStock, stockMovements } = product;
    return {
      product: { id, name, sku },
      stock,
      criticalStock,
      isLowStock: stock <= criticalStock,
      lastMovementAt: stockMovements[0]?.createdAt ?? null,
    };
  }

  async create(dto: CreateStockMovementDto, user: Actor): Promise<StockMovementResponseDto> {
    // Sayım düzeltmesi stoğu doğrudan değiştirdiği için daha yetkili rollere açık
    if (dto.type === MovementType.ADJUSTMENT && user.role === Role.STAFF) {
      throw new ForbiddenException('Sayım düzeltmesini yalnızca Admin veya Depo Müdürü yapabilir');
    }
    const { type } = dto;
    const context = { userId: user.id, note: dto.note };

    if (type === MovementType.ADJUSTMENT) {
      return this.prisma.$transaction((tx) =>
        this.ledger.adjust(tx, dto.productId, dto.quantity, context),
      );
    }
    if (dto.quantity < 1) {
      throw new BadRequestException('Giriş ve çıkışta quantity en az 1 olmalı');
    }
    return this.prisma.$transaction((tx) =>
      this.ledger.change(tx, dto.productId, type, dto.quantity, context),
    );
  }

  increase(productId: number, dto: StockChangeDto, userId: number): Promise<StockMovementResponseDto> {
    return this.prisma.$transaction((tx) =>
      this.ledger.change(tx, productId, MovementType.IN, dto.quantity, { userId, note: dto.note }),
    );
  }

  decrease(productId: number, dto: StockChangeDto, userId: number): Promise<StockMovementResponseDto> {
    return this.prisma.$transaction((tx) =>
      this.ledger.change(tx, productId, MovementType.OUT, dto.quantity, { userId, note: dto.note }),
    );
  }
}
