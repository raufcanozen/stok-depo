import { Component, input, linkedSignal, output } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';

/**
 * Liste sayfalarındaki arama kutusu. Yazmayı 300 ms bekleyip bildirir.
 * Değer dışarıdan değişirse (geri tuşu, menü) kutu da güncellenir.
 */
@Component({
  selector: 'app-search-input',
  imports: [NzIconModule, NzInputModule],
  template: `
    <nz-input-wrapper>
      <nz-icon nzInputPrefix nzType="search" />
      <input
        nz-input
        [placeholder]="placeholder()"
        [value]="text()"
        (input)="onInput($any($event.target).value)"
      />
    </nz-input-wrapper>
  `,
  styles: `
    :host {
      display: inline-block;
    }

    nz-input-wrapper {
      width: 100%;
    }
  `,
})
export class SearchInput {
  readonly placeholder = input('');
  /** Sorgudaki arama metni */
  readonly value = input<string | undefined>('');
  readonly search = output<string>();

  private timer?: ReturnType<typeof setTimeout>;

  /** Kutudaki metin. Kullanıcı yazarken dışarıdan gelen değer üzerine yazılmaz. */
  protected readonly text = linkedSignal<string | undefined, string>({
    source: this.value,
    computation: (value, previous) =>
      this.timer !== undefined && previous ? previous.value : (value ?? ''),
  });

  protected onInput(value: string): void {
    this.text.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.search.emit(value);
    }, 300);
  }
}
