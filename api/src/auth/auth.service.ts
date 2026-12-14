import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicUserSelect } from '../users/user.select.js';
import type { JwtPayload } from './auth.types.js';
import { AuthResponseDto, UserResponseDto } from './dto/auth-response.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { PasswordService } from './password.service.js';
import { RefreshTokenService } from './refresh-token.service.js';

/**
 * Giriş, kayıt ve oturum akışı. Şifre işlemleri PasswordService'e,
 * refresh token saklama/yenileme RefreshTokenService'e bırakılır.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        passwordHash: await this.passwords.hash(dto.password),
      },
      select: publicUserSelect,
    });
    return this.issueTokens(user);
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    // Kullanıcı yoksa da şifre yanlışsa da AYNI mesaj: böylece saldırgan
    // hangi e-postaların sistemde kayıtlı olduğunu öğrenemez.
    const passwordOk = await this.passwords.verify(dto.password, user?.passwordHash ?? null);
    if (!user || !passwordOk) {
      throw new UnauthorizedException('E-posta veya şifre hatalı');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('Hesabınız pasif durumda. Yöneticinizle iletişime geçin.');
    }

    const { passwordHash: _passwordHash, updatedAt: _updatedAt, ...publicUser } = user;
    return this.issueTokens(publicUser);
  }

  async refresh(refreshToken: string): Promise<AuthResponseDto> {
    const user = await this.refreshTokens.consume(refreshToken);
    return this.issueTokens(user);
  }

  logout(refreshToken: string): Promise<void> {
    return this.refreshTokens.revoke(refreshToken);
  }

  async me(userId: number): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Kullanıcı bulunamadı veya pasif');
    }
    return user;
  }

  /**
   * Kullanıcının kendi şifresini değiştirmesi. Mevcut şifre doğru olmalı; başarılı olunca
   * kullanıcının tüm oturumları kapanır (yeni şifreyle tekrar giriş yapar).
   * Yanlış mevcut şifre 401 değil 400 döner: 401, arayüzde "oturum düştü" anlamına gelir.
   */
  async changePassword(userId: number, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    const currentOk = await this.passwords.verify(dto.currentPassword, user?.passwordHash ?? null);
    if (!currentOk) {
      throw new BadRequestException('Mevcut şifre hatalı');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('Yeni şifre mevcut şifreyle aynı olamaz');
    }
    await this.passwords.replace(userId, dto.newPassword);
  }

  private async issueTokens(user: UserResponseDto): Promise<AuthResponseDto> {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = await this.jwt.signAsync(payload);
    const refresh = await this.refreshTokens.issue(user.id);

    return {
      accessToken,
      expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      refreshToken: refresh.token,
      refreshTokenExpiresAt: refresh.expiresAt,
      user,
    };
  }
}
