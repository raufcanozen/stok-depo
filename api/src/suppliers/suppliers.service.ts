import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Paginated } from '../common/dto/paginated-response.dto.js';
import { toOrderBy, toPaginated, toSkipTake } from '../common/utils/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PurchaseOrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CacheService } from '../redis/cache.service.js';
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { SupplierQueryDto } from './dto/supplier-query.dto.js';
import { SupplierResponseDto } from './dto/supplier-response.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';

/** Her sorguda sipariş sayısını da getir */
const withOrderCount = { _count: { select: { purchaseOrders: true } } } satisfies Prisma.SupplierInclude;
type SupplierWithCount = Prisma.SupplierGetPayload<{ include: typeof withOrderCount }>;

@Injectable()
export class SuppliersService {
    constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

    /** Liste seyrek değişir ve sık okunur (ör. form seçim kutuları): önbellekten verilir */
  findAll(query: SupplierQueryDto): Promise<Paginated<SupplierResponseDto>> {
    return this.cache.getOrLoad('suppliers', query, () => this.loadAll(query));
  }

  private async loadAll(query: SupplierQueryDto): Promise<Paginated<SupplierResponseDto>> {
    const where: Prisma.SupplierWhereInput = {
      deletedAt: null, // arşivlenen tedarikçiler listelenmez
      OR: query.search
        ? [
            { name: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
            { taxNumber: { contains: query.search } },
          ]
        : undefined,
    };

    const [suppliers, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        include: withOrderCount,
        orderBy: toOrderBy(query),
        ...toSkipTake(query),
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return toPaginated(suppliers.map(toResponse), total, query);
  }

  async findOne(id: number): Promise<SupplierResponseDto> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, deletedAt: null },
      include: withOrderCount,
    });
    if (!supplier) {
      throw new NotFoundException(`${id} numaralı tedarikçi bulunamadı`);
    }
    return toResponse(supplier);
  }

  async create(dto: CreateSupplierDto): Promise<SupplierResponseDto> {
    // Aynı vergi numarası varsa veritabanı unique hatası → filtre 409 döndürür
    const supplier = await this.prisma.supplier.create({ data: dto, include: withOrderCount });
    return toResponse(supplier);
  }

  async update(id: number, dto: UpdateSupplierDto): Promise<SupplierResponseDto> {
    await this.findOne(id); 
    const supplier = await this.prisma.supplier.update({
      where: { id },
      data: dto,
      include: withOrderCount,
    });
    return toResponse(supplier);
  }

  /**
   * Siparişi olmayan tedarikçi tamamen silinir. Siparişi olan tedarikçi arşivlenir:
   * listelerden kalkar, eski siparişlerde adıyla görünmeye devam eder.
   * Açık (bekleyen/onaylı) siparişi olan tedarikçi silinmez.
   */
  async remove(id: number): Promise<void> {
    const supplier = await this.findOne(id);

    const openOrders = await this.prisma.purchaseOrder.count({
      where: {
        supplierId: id,
        status: { in: [PurchaseOrderStatus.PENDING, PurchaseOrderStatus.APPROVED] },
      },
    });
    if (openOrders > 0) {
      throw new ConflictException(
        `Bu tedarikçinin ${openOrders} açık siparişi var. Siparişler teslim alınmadan veya iptal edilmeden silinemez.`,
      );
    }

    if (supplier.purchaseOrderCount === 0) {
      await this.prisma.supplier.delete({ where: { id } });
      return;
    }
    await this.prisma.supplier.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}

function toResponse({ _count, ...supplier }: SupplierWithCount): SupplierResponseDto {
  return { ...supplier, purchaseOrderCount: _count.purchaseOrders };
}
