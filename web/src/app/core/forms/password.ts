import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

/** Backend'deki şifre kuralları: 8–72 karakter, en az bir harf ve bir rakam */
export const PASSWORD_VALIDATORS: ValidatorFn[] = [
  Validators.required,
  Validators.minLength(8),
  Validators.maxLength(72),
  Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d)/),
];

/** Formdaki iki alan aynı mı? (ör. yeni şifre ve tekrarı). Hata, ikinci alana yazılır. */
export function sameAs(field: string, confirmField: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const confirm = group.get(confirmField);
    if (!confirm) return null;
    const mismatch = group.get(field)?.value !== confirm.value;
    const { mismatch: _old, ...others } = confirm.errors ?? {};
    const rest = Object.keys(others).length ? others : null;
    confirm.setErrors(mismatch ? { ...rest, mismatch: true } : rest);
    return null;
  };
}
