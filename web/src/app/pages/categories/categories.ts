import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTableModule } from 'ng-zorro-antd/table';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/http/api-error';
import { ListQuery } from '../../core/http/paginated';
import { revealErrors } from '../../core/forms/reveal-errors';
import { listPage } from '../../core/http/list-page';
import { PageHeader } from '../../shared/page-header/page-header';
import { SearchInput } from '../../shared/search-input/search-input';
import { CategoriesService } from './categories.service';
import { Category } from './category.models';

@Component({
  selector: 'app-categories',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    NzButtonModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzTableModule,
    PageHeader,
    SearchInput,
  ],
  templateUrl: './categories.html',
  styleUrl: './categories.css',
})
export class Categories {
  private readonly service = inject(CategoriesService);
  private readonly message = inject(NzMessageService);
  protected readonly auth = inject(AuthService);

  // Yetkiler: core/auth/permissions.ts
  protected readonly canEdit = this.auth.can('catalog.edit');
  protected readonly canDelete = this.auth.can('catalog.delete');

  // ---- Liste ----
  protected readonly list = listPage<Category, ListQuery>((query) => this.service.list(query), {
    page: 1,
    limit: 10,
    sortBy: 'createdAt',
    order: 'desc',
  });

  // ---- Ekleme / düzenleme penceresi ----
  protected readonly modalOpen = signal(false);
  protected readonly editing = signal<Category | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', Validators.maxLength(500)],
  });

  protected openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.modalOpen.set(true);
  }

  protected openEdit(category: Category): void {
    this.editing.set(category);
    this.form.reset({ name: category.name, description: category.description ?? '' });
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

    const { name, description } = this.form.getRawValue();
    const editing = this.editing();
    // Açıklama boşsa: eklemede hiç gönderme, düzenlemede null gönder (mevcut açıklama silinsin)
    const input = {
      name: name.trim(),
      description: description.trim() || (editing ? null : undefined),
    };

    this.saving.set(true);
    const request = editing ? this.service.update(editing.id, input) : this.service.create(input);

    request.subscribe({
      next: () => {
        this.message.success(editing ? 'Kategori güncellendi' : 'Kategori eklendi');
        this.saving.set(false);
        this.modalOpen.set(false);
        // Yeni kayıt en üstte görünsün diye eklemeden sonra ilk sayfaya dön
        if (editing) this.list.load();
        else this.list.reloadAfterCreate();
      },
      error: (err: unknown) => {
        // Pencere açık kalır, kullanıcı düzeltip tekrar deneyebilir (ör. aynı ad)
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }

  // ---- Silme ----
  protected remove(category: Category): void {
    this.service.remove(category.id).subscribe({
      next: () => {
        this.message.success(`"${category.name}" silindi`);
        this.list.reloadAfterRemove();
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }
}
