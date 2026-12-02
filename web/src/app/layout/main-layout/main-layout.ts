import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { ROLE_LABELS, Role } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';

interface MenuItem {
  label: string;
  icon: string;
  link: string;
  /** Boşsa herkes görür; doluysa yalnızca bu roller */
  roles?: Role[];
}

const MENU: MenuItem[] = [
  { label: 'Genel bakış', icon: 'dashboard', link: '/dashboard' },
  { label: 'Ürünler', icon: 'appstore', link: '/products' },
  { label: 'Stok Hareketleri', icon: 'swap', link: '/stock-movements' },
  { label: 'Kategoriler', icon: 'tags', link: '/categories' },
  { label: 'Depolar', icon: 'home', link: '/warehouses' },
  { label: 'Tedarikçiler', icon: 'shop', link: '/suppliers' },
  { label: 'Siparişler', icon: 'shopping-cart', link: '/purchase-orders' },
  { label: 'Kullanıcılar', icon: 'team', link: '/users', roles: ['ADMIN'] },
];

@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NzButtonModule,
    NzIconModule,
    NzLayoutModule,
    NzMenuModule,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  protected readonly auth = inject(AuthService);
  protected readonly roleLabels = ROLE_LABELS;

  protected readonly menu = computed(() =>
    MENU.filter((item) => !item.roles || this.auth.hasRole(...item.roles)),
  );
  /** Yan menü kapalı mı? Geniş ekranda NG-ZORRO açık tutar, dar ekranda kapatır. */
  protected readonly collapsed = signal(false);

  constructor() {
    // Dar ekranda bir sayfaya geçilince menü kendiliğinden kapanır (içeriği örtmesin)
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (window.matchMedia('(max-width: 991.98px)').matches) this.collapsed.set(true);
      });
  }
}
