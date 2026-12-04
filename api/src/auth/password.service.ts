import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';

@Injectable()
export class PasswordService {
  private static readonly ROUNDS = 10;

  /**
   * Kullanıcı bulunamadığında karşılaştırılacak sahte hash. Böylece "böyle bir e-posta yok"
   * ile "şifre yanlış" aynı sürede biter; yanıt süresinden kayıtlı e-postalar anlaşılamaz.
   */
  private readonly dummyHash = bcrypt.hash('zamanlama-esitleme', PasswordService.ROUNDS);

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
}
