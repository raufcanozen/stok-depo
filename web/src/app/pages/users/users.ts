import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule, NzSelectOptionInterface } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ROLE_LABELS, Role } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/http/api-error';
import { PASSWORD_VALIDATORS } from '../../core/forms/password';
import { revealErrors } from '../../core/forms/reveal-errors';
import { listPage } from '../../core/http/list-page';
import { PageHeader } from '../../shared/page-header/page-header';
import { SearchInput } from '../../shared/search-input/search-input';
import { ManagedUser, UserQuery } from './user.models';
import { UsersService } from './users.service';

/** Kullanıcı yönetimi: yalnızca Admin (route'ta permissionGuard, backend'de @Roles) */
@Component({
  selector: 'app-users',
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    NzButtonModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeader,
    SearchInput,
  ],
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class Users {
  private readonly service = inject(UsersService);
  private readonly message = inject(NzMessageService);
  private readonly auth = inject(AuthService);
  protected readonly roleLabels = ROLE_LABELS;

  /** Giriş yapan admin: kendi rolünü ve aktifliğini değiştiremez (backend kuralı) */
  protected readonly meId = this.auth.user()?.id;

  protected readonly roleOptions: NzSelectOptionInterface[] = (
    Object.keys(ROLE_LABELS) as Role[]
  ).map((role) => ({ label: ROLE_LABELS[role], value: role }));
  protected readonly activeOptions: NzSelectOptionInterface[] = [
    { label: 'Aktif', value: true },
    { label: 'Pasif', value: false },
  ];

  // ---- Liste ----
  protected readonly list = listPage<ManagedUser, UserQuery>((query) => this.service.list(query), {
    page: 1,
    limit: 10,
    sortBy: 'createdAt',
    order: 'desc',
  });
  /** Aktiflik anahtarı değiştirilen kullanıcı (yükleniyor göstergesi için) */
  protected readonly toggling = signal<number | null>(null);

  protected onRoleFilter(role: Role | null): void {
    this.list.setQuery({ role: role ?? undefined, page: 1 });
  }

  protected onActiveFilter(isActive: boolean | null): void {
    this.list.setQuery({ isActive: isActive ?? undefined, page: 1 });
  }

  /** Listedeki anahtardan aktifleştirme / pasifleştirme */
  protected setActive(user: ManagedUser, isActive: boolean): void {
    this.toggling.set(user.id);
    this.service.update(user.id, { isActive }).subscribe({
      next: (updated) => {
        this.list.replaceRow((u) => u.id === updated.id, updated);
        this.message.success(`${updated.name} ${isActive ? 'aktifleştirildi' : 'pasifleştirildi'}`);
        this.toggling.set(null);
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.toggling.set(null);
      },
    });
  }

  // ---- Ekleme / düzenleme penceresi ----
  protected readonly modalOpen = signal(false);
  protected readonly editing = signal<ManagedUser | null>(null);
  protected readonly saving = signal(false);

  // Kurallar backend'deki CreateUserDto / UpdateUserDto ile aynı
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    password: ['', PASSWORD_VALIDATORS],
    role: new FormControl<Role>('STAFF', { nonNullable: true }),
    isActive: [true],
  });

  protected openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.form.enable();
    this.modalOpen.set(true);
  }

  protected openEdit(user: ManagedUser): void {
    this.editing.set(user);
    this.form.reset({
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    });
    // E-posta ve şifre bu ekrandan değişmez (backend'deki UpdateUserDto'da yoklar).
    // Devre dışı alanlar doğrulanmaz ve getRawValue dışında değere girmez.
    this.form.controls.email.disable();
    this.form.controls.password.disable();
    // Admin kendi rolünü ve aktifliğini değiştiremez
    if (user.id === this.meId) {
      this.form.controls.role.disable();
      this.form.controls.isActive.disable();
    } else {
      this.form.controls.role.enable();
      this.form.controls.isActive.enable();
    }
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
  }

  protected save(): void {
    if (this.form.invalid) {
      revealErrors(this.form);
      return;
    }

    const editing = this.editing();
    // form.value devre dışı alanları içermez: düzenlemede yalnızca değişebilen alanlar gider
    const value = this.form.value;
    const request = editing
      ? this.service.update(editing.id, {
          name: value.name?.trim(),
          role: value.role,
          isActive: value.isActive,
        })
      : this.service.create({
          name: this.form.controls.name.value.trim(),
          email: this.form.controls.email.value.trim(),
          password: this.form.controls.password.value,
          role: this.form.controls.role.value,
        });

    this.saving.set(true);
    request.subscribe({
      next: (user) => {
        this.message.success(editing ? `${user.name} güncellendi` : `${user.name} eklendi`);
        this.saving.set(false);
        this.modalOpen.set(false);
        if (editing) this.list.load();
        else this.list.reloadAfterCreate();
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }

  // ---- Şifre sıfırlama penceresi ----
  /** Şifresi sıfırlanan kullanıcı (null: pencere kapalı) */
  protected readonly resetting = signal<ManagedUser | null>(null);
  protected readonly resetSaving = signal(false);
  protected readonly resetForm = inject(NonNullableFormBuilder).group({
    newPassword: ['', PASSWORD_VALIDATORS],
  });

  protected openReset(user: ManagedUser): void {
    this.resetForm.reset();
    this.resetting.set(user);
  }

  protected closeReset(): void {
    this.resetting.set(null);
  }

  protected saveReset(): void {
    const user = this.resetting();
    if (!user) return;
    if (this.resetForm.invalid) {
      revealErrors(this.resetForm);
      return;
    }

    this.resetSaving.set(true);
    this.service.resetPassword(user.id, this.resetForm.getRawValue().newPassword).subscribe({
      next: () => {
        this.message.success(`${user.name} için yeni şifre belirlendi; açık oturumları kapatıldı`);
        this.resetSaving.set(false);
        this.resetting.set(null);
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.resetSaving.set(false);
      },
    });
  }
}
