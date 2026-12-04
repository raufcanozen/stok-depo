import { AbstractControl, FormArray, FormGroup } from '@angular/forms';

/**
 * Formdaki tüm alanları (iç içe gruplar ve listeler dahil) "değişti" sayar;
 * böylece kullanıcının hiç dokunmadığı boş alanların hata mesajları da görünür.
 */
export function revealErrors(control: AbstractControl): void {
  control.markAsDirty();
  if (control instanceof FormGroup || control instanceof FormArray) {
    Object.values(control.controls).forEach(revealErrors);
  }
  control.updateValueAndValidity({ onlySelf: true });
}
