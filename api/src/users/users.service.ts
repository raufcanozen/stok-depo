import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { UserResponseDto } from '../auth/dto/auth-response.dto.js';
import { NewPasswordDto } from '../auth/dto/new-password.dto.js';
import { PasswordService } from '../auth/password.service.js';
import { RefreshTokenService } from '../auth/refresh-token.service.js';
import type { Paginated } from '../common/dto/paginated-response.dto.js';
import { toOrderBy, toPaginated, toSkipTake } from '../common/utils/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserQueryDto } from './dto/user-query.dto.js';
import { publicUserSelect } from './user.select.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async findAll(query: UserQueryDto): Promise<Paginated<UserResponseDto>> {
    const where: Prisma.UserWhereInput = {
      role: query.role,
      isActive: query.isActive,
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: publicUserSelect,
        orderBy: toOrderBy(query),
        ...toSkipTake(query),
      }),
      this.prisma.user.count({ where }),
    ]);

    return toPaginated(users, total, query);
  }

  async findOne(id: number): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: publicUserSelect });
    if (!user) {
      throw new NotFoundException(`${id} numaralı kullanıcı bulunamadı`);
    }
    return user;
  }

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    const passwordHash = await this.passwords.hash(dto.password);
    return this.prisma.user.create({
      data: { name: dto.name, email: dto.email, role: dto.role, passwordHash },
      select: publicUserSelect,
    });
  }

  /**
   * @param currentUserId İşlemi yapan admin'in id'si (kendini kilitlememesi için)
   */
  async update(id: number, dto: UpdateUserDto, currentUserId: number): Promise<UserResponseDto> {
    const existing = await this.findOne(id); // yoksa 404

    // Admin kendi hesabını pasifleştiremez veya kendi admin yetkisini kaldıramaz.
    // Aksi halde sistemde hiç admin kalmayabilir.
    if (id === currentUserId) {
      if (dto.isActive === false) {
        throw new BadRequestException('Kendi hesabınızı pasifleştiremezsiniz');
      }
      if (dto.role && dto.role !== Role.ADMIN) {
        throw new BadRequestException('Kendi admin yetkinizi kaldıramazsınız');
      }
    }

    const roleChanged = dto.role !== undefined && dto.role !== existing.role;
    const deactivated = dto.isActive === false && existing.isActive;

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: dto,
        select: publicUserSelect,
      });

      // Rol değiştiyse veya kullanıcı pasifleştirildiyse açık oturumlarını kapat:
      // eski rolü taşıyan token'larla yeni access token alamasın.
      if (roleChanged || deactivated) {
        await this.refreshTokens.revokeAllForUser(id, tx);
      }
      return user;
    });
  }

  /**
   * Admin'in bir kullanıcıya yeni şifre belirlemesi (şifresini unutan kullanıcı için).
   * Kullanıcının açık oturumları kapanır. Admin kendi şifresini buradan değil,
   * mevcut şifresini girerek "şifre değiştir" ile değiştirir.
   */
  async resetPassword(id: number, dto: NewPasswordDto, currentUserId: number): Promise<void> {
    if (id === currentUserId) {
      throw new BadRequestException(
        'Kendi şifrenizi buradan sıfırlayamazsınız; mevcut şifrenizle "Şifre değiştir"i kullanın',
      );
    }
    await this.findOne(id); // yoksa 404
    await this.passwords.replace(id, dto.newPassword);
  }
}
