import type { Request } from 'express';
import type { Role } from '../generated/prisma/enums.js';

/** Access token'ın içine yazılan bilgiler */
export interface JwtPayload {
  sub: number;
  email: string;
  role: Role;
}

/** İşlemi yapan kullanıcı: rol kuralları ve hareket kaydı için yeterli bilgi */
export interface Actor {
  id: number;
  role: Role;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}