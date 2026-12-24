import { Routes } from '@angular/router';
import { authGuard, guestGuard, permissionGuard } from './core/auth/auth.guard';
import { MainLayout } from './layout/main-layout/main-layout';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Giriş | Stok ve Depo Yönetimi',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    // Giriş gerektiren tüm sayfalar layout'un içinde açılır
    path: '',
    component: MainLayout,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Genel bakış | Stok ve Depo Yönetimi',
        loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'categories',
        title: 'Kategoriler | Stok ve Depo Yönetimi',
        loadComponent: () => import('./pages/categories/categories').then((m) => m.Categories),
      },
      {
        path: 'warehouses',
        title: 'Depolar | Stok ve Depo Yönetimi',
        loadComponent: () => import('./pages/warehouses/warehouses').then((m) => m.Warehouses),
      },
      {
        path: 'warehouses/:id',
        title: 'Depo detayı | Stok ve Depo Yönetimi',
        loadComponent: () =>
          import('./pages/warehouse-detail/warehouse-detail').then((m) => m.WarehouseDetail),
      },
      {
        path: 'suppliers',
        title: 'Tedarikçiler | Stok ve Depo Yönetimi',
        loadComponent: () => import('./pages/suppliers/suppliers').then((m) => m.Suppliers),
      },
      {
        path: 'suppliers/:id',
        title: 'Tedarikçi detayı | Stok ve Depo Yönetimi',
        loadComponent: () =>
          import('./pages/supplier-detail/supplier-detail').then((m) => m.SupplierDetail),
      },
      {
        path: 'products',
        title: 'Ürünler | Stok ve Depo Yönetimi',
        loadComponent: () => import('./pages/products/products').then((m) => m.Products),
      },
      {
        path: 'products/:id',
        title: 'Ürün detayı | Stok ve Depo Yönetimi',
        loadComponent: () =>
          import('./pages/product-detail/product-detail').then((m) => m.ProductDetail),
      },
      {
        path: 'stock-movements',
        title: 'Stok hareketleri | Stok ve Depo Yönetimi',
        loadComponent: () =>
          import('./pages/stock-movements/stock-movements').then((m) => m.StockMovements),
      },
      {
        path: 'purchase-orders',
        title: 'Satın alma siparişleri | Stok ve Depo Yönetimi',
        loadComponent: () =>
          import('./pages/purchase-orders/purchase-orders').then((m) => m.PurchaseOrders),
      },
      {
        path: 'purchase-orders/:id',
        title: 'Sipariş detayı | Stok ve Depo Yönetimi',
        loadComponent: () =>
          import('./pages/purchase-order-detail/purchase-order-detail').then(
            (m) => m.PurchaseOrderDetail,
          ),
      },
      {
        // Yalnızca Admin: adresi elle yazan başka bir rol ana sayfaya gönderilir
        path: 'users',
        title: 'Kullanıcılar | Stok ve Depo Yönetimi',
        canActivate: [permissionGuard('users.manage')],
        loadComponent: () => import('./pages/users/users').then((m) => m.Users),
      },
    ],
  },
  // Bilinmeyen adresler ana sayfaya yönlenir
  { path: '**', redirectTo: '' },
];
