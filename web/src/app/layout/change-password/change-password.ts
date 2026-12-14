import { Component, inject, model, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { AuthService } from '../../core/auth/auth.service';
import { PASSWORD_VALIDATORS, sameAs } from '../../core/forms/password';
import { revealErrors } from '../../core/forms/reveal-errors';
import { errorMessage } from '../../core/http/api-error';

/**
 * Giriş yapan kullanıcının kendi şifresini değiştirdiği pencere.
 * Başarılı olunca backend tüm oturumları kapatır; kullanıcı yeni şifresiyle tekrar giriş yapar.
 */
@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, NzFormModule, NzInputModule, NzModalModule],
  templateUrl: './change-password.html',
})
export class ChangePassword {
  private readonly auth = inject(AuthService);
  private readonly message = inject(NzMessageService);

  /** Pencere açık mı? Üst bileşenle iki yönlü bağlanır: [(open)] */
  readonly open = model(false);
  protected readonly saving = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', PASSWORD_VALIDATORS],
      confirmPassword: ['', Validators.required],
    },
    { validators: sameAs('newPassword', 'confirmPassword') },
  );

  protected close(): void {
    this.open.set(false);
    this.form.reset();
  }

  protected save(): void {
    if (this.form.invalid) {
      revealErrors(this.form);
      return;
    }

    const { currentPassword, newPassword } = this.form.getRawValue();
    this.saving.set(true);
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.close();
        this.message.success('Şifreniz değiştirildi. Yeni şifrenizle tekrar giriş yapın.');
        this.auth.logout();
      },
      error: (err: unknown) => {
        this.message.error(errorMessage(err));
        this.saving.set(false);
      },
    });
  }
}
