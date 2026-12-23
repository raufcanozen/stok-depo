import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { ROLE_LABELS } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { Permission } from '../../core/auth/permissions';
import { ChangePassword } from '../change-password/change-password';
import { LowStockAlert } from '../low-stock-alert/low-stock-alert';
import { LowStockService } from '../low-stock-alert/low-stock.service';

interface MenuItem {
  label: string;
  icon: string;
  link: string;
  /** Boşsa herkes görür; doluysa yalnızca bu yetkiye sahip olanlar */
  permission?: Permission;
}

/** Yan menü. Her yeni sayfa için buraya bir satır eklenir. */
const MENU: MenuItem[] = [
  { label: 'Genel bakış', icon: 'dashboard', link: '/dashboard' },
  { label: 'Ürünler', icon: 'appstore', link: '/products' },
  { label: 'Stok hareketleri', icon: 'swap', link: '/stock-movements' },
  { label: 'Siparişler', icon: 'shopping-cart', link: '/purchase-orders' },
  { label: 'Kategoriler', icon: 'tags', link: '/categories' },
  { label: 'Depolar', icon: 'home', link: '/warehouses' },
  { label: 'Tedarikçiler', icon: 'shop', link: '/suppliers' },
  { label: 'Kullanıcılar', icon: 'team', link: '/users', permission: 'users.manage' },
];

/** Giriş yapıldıktan sonraki tüm sayfaların çerçevesi: yan menü + üst bar + içerik */
@Component({
  selector: 'app-main-layout',
    imports: [
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NzButtonModule,
    NzDrawerModule,
    NzIconModule,
    NzLayoutModule,
    NzMenuModule,
    ChangePassword,
    LowStockAlert,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  protected readonly auth = inject(AuthService);
  protected readonly roleLabels = ROLE_LABELS;

  /** Kullanıcının rolüne göre görünen menü öğeleri */
  protected readonly menu = computed(() =>
    MENU.filter((item) => !item.permission || this.auth.can(item.permission)),
  );

    
  protected readonly menuOpen = signal(false);

  /** "Şifre değiştir" penceresi açık mı? */
  protected readonly changingPassword = signal(false);

    constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
            .subscribe(() => this.menuOpen.set(false));

    const lowStock = inject(LowStockService);
    lowStock.start();
    inject(DestroyRef).onDestroy(() => lowStock.stop());
  }
}
