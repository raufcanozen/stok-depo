import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicUserSelect } from '../users/user.select.js';
import { UserResponseDto } from './dto/auth-response.dto.js';

const INVALID_REFRESH = 'Oturum yenilenemedi. Lütfen tekrar giriş yapın.';

/** Veritabanı istemcisi: normal bağlantı veya açık bir transaction */
type Db = PrismaService | Prisma.TransactionClient;

/**
 * Refresh token'ların tüm yaşam döngüsü: üretme, tek kullanımlık yenileme (rotation), iptal.
 * Token'ın kendisi değil SHA-256 hash'i saklanır.
 */
@Injectable()
export class RefreshTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Kullanıcı için yeni bir refresh token üretip kaydeder */
  async issue(userId: number): Promise<{ token: string; expiresAt: Date }> {
    // Tahmin edilemez rastgele bir değer (JWT değil)
    const token = randomBytes(48).toString('base64url');
    const days = Number(this.config.get('JWT_REFRESH_EXPIRES_DAYS', 7));
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt },
    });
    return { token, expiresAt };
  }

  /**
   * Token'ı kullanılmış sayar ve sahibini döndürür. Her token yalnızca bir kez kullanılabilir.
   * İptal edilmiş bir token tekrar gelirse çalınmış olabilir: kullanıcının tüm oturumları kapatılır.
   */
  async consume(token: string): Promise<UserResponseDto> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: publicUserSelect } },
    });

    if (!stored) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }
    if (stored.revokedAt) {
      await this.revokeAllForUser(stored.userId);
      throw new UnauthorizedException(INVALID_REFRESH);
    }
    if (stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    // Aynı token'la aynı anda gelen iki istekten yalnızca biri geçer
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }
    return stored.user;
  }

  /** Token'ı iptal eder. Token zaten geçersizse de sessizce başarılı olur. */
  async revoke(token: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Kullanıcının açık tüm oturumlarını kapatır. Transaction içinde de çağrılabilir. */
  async revokeAllForUser(userId: number, db: Db = this.prisma): Promise<void> {
    await db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
