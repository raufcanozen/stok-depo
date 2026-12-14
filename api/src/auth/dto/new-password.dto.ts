import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { MaxBytes } from '../../common/validators/max-bytes.decorator.js';

/** Yeni şifre. Kurallar kayıttaki şifreyle aynı. Admin'in şifre sıfırlamasında da kullanılır. */
export class NewPasswordDto {
  /** En az 8 karakter; en az bir harf ve bir rakam içermeli */
  @IsString()
  @MinLength(8, { message: 'Yeni şifre en az 8 karakter olmalı' })
  @MaxLength(72, { message: 'Yeni şifre en fazla 72 karakter olabilir' })
  @MaxBytes(72, {
    message: 'Yeni şifre çok uzun: en fazla 72 bayt olabilir (ğ, ş, ü gibi harfler 2 bayt sayılır)',
  })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, { message: 'Yeni şifre en az bir harf ve bir rakam içermeli' })
  newPassword: string;
}
