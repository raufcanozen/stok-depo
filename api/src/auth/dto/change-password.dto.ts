import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NewPasswordDto } from './new-password.dto.js';

/** Kullanıcının kendi şifresini değiştirmesi: mevcut şifre + yeni şifre */
export class ChangePasswordDto extends NewPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Mevcut şifre boş olamaz' })
  @MaxLength(72, { message: 'Mevcut şifre en fazla 72 karakter olabilir' })
  currentPassword: string;
}
