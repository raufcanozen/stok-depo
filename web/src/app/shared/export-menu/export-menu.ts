import { Component, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { ExportFormat } from '../../core/export/export';

/** "Dışa aktar" butonu: CSV, Excel veya PDF seçilir; seçilen biçim (export) ile bildirilir */
@Component({
  selector: 'app-export-menu',
  imports: [NzButtonModule, NzDropdownModule, NzIconModule],
  template: `
    <button
      nz-button
      nz-dropdown
      nzTrigger="click"
      [nzDropdownMenu]="menu"
      [nzLoading]="loading()"
      [disabled]="disabled()"
    >
      <nz-icon nzType="download" />
      Dışa aktar
      <nz-icon nzType="down" />
    </button>
    <nz-dropdown-menu #menu="nzDropdownMenu">
      <ul nz-menu>
        <li nz-menu-item (click)="export.emit('xlsx')">Excel (.xlsx)</li>
        <li nz-menu-item (click)="export.emit('pdf')">PDF</li>
        <li nz-menu-item (click)="export.emit('csv')">CSV</li>
      </ul>
    </nz-dropdown-menu>
  `,
})
export class ExportMenu {
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly export = output<ExportFormat>();
}
