import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { PreloadAllModules, provideRouter, withPreloading } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { registerLocaleData } from '@angular/common';
import tr from '@angular/common/locales/tr';
import { tr_TR, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { provideNzConfig } from 'ng-zorro-antd/core/config';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import {
  AppstoreOutline,
  HomeOutline,
  LockOutline,
  LogoutOutline,
  PlusOutline,
  SearchOutline,
  ShopOutline,
  TagsOutline,
  UserOutline,
  ArrowLeftOutline,
  EditOutline,
  MinusOutline,
  SwapOutline,
  DeleteOutline,
  DownloadOutline,
  ShoppingCartOutline,
  TeamOutline,
  DashboardOutline,
  MenuOutline,
  BellOutline,
  UploadOutline,
  DownOutline,
} from '@ant-design/icons-angular/icons';
import { authInterceptor } from './core/auth/auth.interceptor';
import { stockChangeInterceptor } from './layout/low-stock-alert/stock-change.interceptor';
import { routes } from './app.routes';

registerLocaleData(tr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withPreloading(PreloadAllModules)),

    { provide: LOCALE_ID, useValue: 'tr' },

    provideHttpClient(withFetch(), withInterceptors([authInterceptor, stockChangeInterceptor])),
    provideNzI18n(tr_TR),
    provideNzDateFnsAdapter(),

    provideNzIcons([
      UserOutline,
      LockOutline,
      LogoutOutline,
      TagsOutline,
      PlusOutline,
      SearchOutline,
      HomeOutline,
      ShopOutline,
      AppstoreOutline,
      ArrowLeftOutline,
      EditOutline,
      MinusOutline,
      SwapOutline,
      DeleteOutline,
      ShoppingCartOutline,
      TeamOutline,
      DashboardOutline,
      DownloadOutline,
      MenuOutline,
      BellOutline,
      UploadOutline,
      DownOutline,
    ]),
    // Ana renk (styles.css'teki --accent ile aynı). angular.json'da variable.min.css gerekir.
    provideNzConfig({ theme: { primaryColor: '#002FA7' } }),
  ],
};
