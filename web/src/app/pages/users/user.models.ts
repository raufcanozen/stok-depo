import { Role, User } from '../../core/auth/auth.models';
import { ListQuery } from '../../core/http/paginated';

/** GET /api/users yanıtındaki bir kayıt (giriş yapan kullanıcıyla aynı yapı) */
export type ManagedUser = User;

/** POST /api/users gövdesi: admin yeni kullanıcı oluşturur */
export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

/** PATCH /api/users/:id gövdesi: yalnızca gönderilen alanlar değişir */
export interface UpdateUserInput {
  name?: string;
  role?: Role;
  isActive?: boolean;
}

/** GET /api/users sorgusu */
export interface UserQuery extends ListQuery {
  role?: Role;
  isActive?: boolean;
}
