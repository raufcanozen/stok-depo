import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { RouterLink } from '@angular/router';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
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
import { Warehouse } from './warehouse.models';
import { WarehousesService } from './warehouses.service';
import { CapacityCheck } from './capacity-check';

@Component({
  selector: 'app-warehouses',
  imports: [
    RouterLink,
    DecimalPipe,
    ReactiveFormsModule,
    NzButtonModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzTableModule,
    PageHeader,
    SearchInput,
  ],
  templateUrl: './warehouses.html',
  providers: [CapacityCheck],
  styleUrl: './warehouses.css',
})
export class Warehouses {
  private readonly service = inject(WarehousesService);
  private readonly message = inject(NzMessageService);
  private readonly capacity = inject(CapacityCheck);
  protected readonly auth = inject(AuthService);

  // Yetkiler: core/auth/permissions.ts
  protected readonly canEdit = this.auth.can('catalog.edit');
  protected readonly canDelete = this.auth.can('catalog.delete');

  // ---- Liste ----
  protected readonly list = listPage<Warehouse, ListQuery>((query) => this.service.list(query), {
    page: 1,
    limit: 10,
    sortBy: 'createdAt',
    order: 'desc',
  });

  // ---- Ekleme / düzenleme penceresi ----
  protected readonly modalOpen = signal(false);
  protected readonly editing = signal<Warehouse | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    location: ['', Validators.maxLength(255)],
    // Boş bırakılabilir: nz-input-number boşken null verir
    capacity: new FormControl<number | null>(null, Validators.min(1)),
  });

  protected openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.modalOpen.set(true);
  }

  protected openEdit(warehouse: Warehouse): void {
    this.editing.set(warehouse);
    this.form.reset({
      name: warehouse.name,
      location: warehouse.location ?? '',
      capacity: warehouse.capacity,
    });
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

    const { name, location, capacity } = this.form.getRawValue();
    const editing = this.editing();
    // Boş alan: eklemede hiç gönderme, düzenlemede null gönder (mevcut değer silinsin)
    const empty = editing ? null : undefined;
    const input = {
      name: name.trim(),
      location: location.trim() || empty,
      capacity: capacity ?? empty,
    };

    // Kapasite küçültülüyorsa mevcut stoğun altına inip inmediği önce sorulur
    this.saving.set(true);
    const check =
      editing && capacity !== null && capacity !== editing.capacity
        ? this.capacity.confirmNewCapacity(editing.id, capacity)
        : of(true);
    check.subscribe((ok) => {
      if (!ok) {
        this.saving.set(false);
        return;
      }
      this.submit(
        editing ? this.service.update(editing.id, input) : this.service.create(input),
        editing !== null,
      );
    });
  }

  private submit(request: Observable<Warehouse>, editing: boolean): void {
    request.subscribe({
      next: () => {
        this.message.success(editing ? 'Depo güncellendi' : 'Depo eklendi');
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

  // ---- Silme ----
  protected remove(warehouse: Warehouse): void {
    this.service.remove(warehouse.id).subscribe({
      next: () => {
        this.message.success(`"${warehouse.name}" silindi`);
        const { page } = this.list.query();
        if (this.list.rows().length === 1 && page > 1) this.list.setQuery({ page: page - 1 });
        else this.list.load();
      },
      error: (err: unknown) => this.message.error(errorMessage(err)),
    });
  }
}
