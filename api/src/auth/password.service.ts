import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { RefreshTokenService } from './refresh-token.service.js';

@Injectable()
export class PasswordService {
  private static readonly ROUNDS = 10;

  /**
   * Kullanıcı bulunamadığında karşılaştırılacak sahte hash. Böylece "böyle bir e-posta yok"
   * ile "şifre yanlış" aynı sürede biter; yanıt süresinden kayıtlı e-postalar anlaşılamaz.
   */
  private readonly dummyHash = bcrypt.hash('zamanlama-esitleme', PasswordService.ROUNDS);

  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  hash(password: string): Promise<string> {
    return bcrypt.hash(password, PasswordService.ROUNDS);
  }

  /** Hash yoksa (kullanıcı bulunamadı) yine de aynı işi yapıp false döner */
  async verify(password: string, hash: string | null): Promise<boolean> {
    if (hash === null) {
      await bcrypt.compare(password, await this.dummyHash);
      return false;
    }
    return bcrypt.compare(password, hash);
  }

  /**
   * Kullanıcının şifresini değiştirir ve açık tüm oturumlarını kapatır: şifreyi bilen
   * başka biri eski oturumla yeni access token alamaz. Şifre değiştirme ve sıfırlama ortak kullanır.
   */
  async replace(userId: number, newPassword: string): Promise<void> {
    const passwordHash = await this.hash(newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await this.refreshTokens.revokeAllForUser(userId, tx);
    });
  }
}
