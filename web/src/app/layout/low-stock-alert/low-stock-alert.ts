import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { LowStockService } from './low-stock.service';

/** Üst çubuktaki zil: kritik stoktaki ürün sayısı ve tıklanınca açılan kısa liste */
@Component({
  selector: 'app-low-stock-alert',
  imports: [RouterLink, NzBadgeModule, NzButtonModule, NzIconModule, NzPopoverModule],
  templateUrl: './low-stock-alert.html',
  styleUrl: './low-stock-alert.css',
})
export class LowStockAlert {
  protected readonly alert = inject(LowStockService);

  /** Panel açık mı? */
  protected readonly open = signal(false);

  /** Listede gösterilmeyen ürün sayısı ("ve 3 ürün daha") */
  protected readonly more = computed(() => (this.alert.count() ?? 0) - this.alert.items().length);

  protected readonly label = computed(() => {
    const count = this.alert.count();
    return count ? `Kritik stok uyarıları: ${count} ürün` : 'Kritik stok uyarıları';
  });
}
