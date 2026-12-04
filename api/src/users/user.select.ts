import { Prisma } from '../generated/prisma/client.js';

/** Kullanıcının dışarıya gösterilebilen alanları (şifre hash'i asla seçilmez) */
export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;
