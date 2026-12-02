import { DatePipe } from '@angular/common';
import { Component, effect, inject, signal, untracked } from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Subscription } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule, NzSelectOptionInterface } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule, NzTableSortOrder } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ROLE_LABELS, Role } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/http/api-error';
import { listState } from '../../core/http/list-state';
import { PageHeader } from '../../shared/page-header/page-header';
import { SearchInput } from '../../shared/search-input/search-input';
import { ManagedUser, UserQuery } from './user.models';
import { UsersService } from './users.service';

/** Backend'deki şifre kuralı: en az bir harf ve bir rakam */
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)/;

/** Kullanıcı yönetimi: yalnızca Admin (route'ta roleGuard, backend'de @Roles) */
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
  protected readonly list = listState<UserQuery>({
    page: 1,
    limit: 10,
    sortBy: 'createdAt',
    order: 'desc',
  });
  protected readonly query = this.list.query;
  protected readonly rows = signal<ManagedUser[]>([]);
  protected readonly total = signal<number | null>(null);
  protected readonly loading = signal(false);
  /** Aktiflik anahtarı değiştirilen kullanıcı (yükleniyor göstergesi için) */
  protected readonly toggling = signal<number | null>(null);
  /** Süren liste isteği: yenisi başlarken iptal edilir (eski yanıt yeni sonucu ezmesin) */
  private loadSub?: Subscription;

  constructor() {
    // Sorgu her değiştiğinde (filtre, sayfa, geri tuşu) liste yeniden yüklenir
    effect(() => {
      this.query();
      untracked(() => this.load());
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.loadSub?.unsubscribe();
    this.loadSub = this.service.list(this.query()).subscribe({
      next: (res) => {
        this.rows.set(res.data);
        this.total.set(res.meta.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.loading.set(false);
      },
    });
  }

  private setQuery(change: Partial<UserQuery>): void {
    // Sorgu aynı kaldıysa (ör. zaten 1. sayfadayken) adres değişmez; liste elle yenilenir
    if (!this.list.set(change)) this.load();
  }

  protected onPageChange(page: number): void {
    this.setQuery({ page });
  }

  protected onPageSizeChange(limit: number): void {
    this.setQuery({ limit, page: 1 });
  }

  protected onSort(sortBy: string, order: NzTableSortOrder): void {
    // Başka bir sütuna geçilince eski sütun da "kaldırıldı" bildirir; onu yok say
    if (!order && this.query().sortBy !== sortBy) return;
    this.setQuery(
      order
        ? { sortBy, order: order === 'ascend' ? 'asc' : 'desc' }
        : { sortBy: 'createdAt', order: 'desc' },
    );
  }

  protected onSearch(search: string): void {
    this.setQuery({ search, page: 1 });
  }

  protected onRoleFilter(role: Role | null): void {
    this.setQuery({ role: role ?? undefined, page: 1 });
  }

  protected onActiveFilter(isActive: boolean | null): void {
    this.setQuery({ isActive: isActive ?? undefined, page: 1 });
  }

  /** Listedeki anahtardan aktifleştirme / pasifleştirme */
  protected setActive(user: ManagedUser, isActive: boolean): void {
    this.toggling.set(user.id);
    this.service.update(user.id, { isActive }).subscribe({
      next: (updated) => {
        this.rows.update((rows) => rows.map((u) => (u.id === updated.id ? updated : u)));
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
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(72),
        Validators.pattern(PASSWORD_PATTERN),
      ],
    ],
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
      Object.values(this.form.controls).forEach((control) => {
        control.markAsDirty();
        control.updateValueAndValidity();
      });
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
        if (editing) this.load();
        else this.setQuery({ page: 1 });
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }
}
