import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize, map, Observable, shareReplay, tap, throwError } from 'rxjs';
import { AuthResponse, Role, User } from './auth.models';
import { Session, SessionStore } from './session.store';
import { Permission, PERMISSIONS } from './permissions';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly store = inject(SessionStore);

  private readonly session = signal<Session | null>(this.store.read());

  /** Giriş yapan kullanıcı (yoksa null) */
  readonly user = computed(() => this.session()?.user ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);

  /** Devam eden refresh isteği (aynı anda yalnızca bir tane olsun diye) */
  private refreshInFlight: Observable<string> | null = null;

  /** Kullanıcının rolü verilen rollerden biri mi? */
  hasRole(...roles: readonly Role[]): boolean {
    const user = this.user();
    return user !== null && roles.includes(user.role);
  }

  /** Kullanıcı bu işlemi yapabilir mi? (butonları gizlemek için) */
  can(permission: Permission): boolean {
    return this.hasRole(...PERMISSIONS[permission]);
  }

  get accessToken(): string | null {
    return this.session()?.accessToken ?? null;
  }

  login(email: string, password: string): Observable<User> {
    return this.http.post<AuthResponse>('/api/auth/login', { email, password }).pipe(
      tap((res) => this.saveSession(res)),
      map((res) => res.user),
    );
  }

  /**
   * Yeni access token alır. Aynı anda birden fazla istek 401 alırsa hepsi
   * TEK refresh isteğini bekler. Backend kullanılmış bir refresh token'ı
   * tekrar görürse tüm oturumları kapattığı için bu önemli.
   */
  refresh(): Observable<string> {
    const refreshToken = this.session()?.refreshToken;
    if (!refreshToken) {
      return throwError(() => new Error('Oturum yok'));
    }

    this.refreshInFlight ??= this.http
      .post<AuthResponse>('/api/auth/refresh-token', { refreshToken })
      .pipe(
        tap((res) => this.saveSession(res)),
        map((res) => res.accessToken),
        finalize(() => (this.refreshInFlight = null)),
        shareReplay(1),
      );
    return this.refreshInFlight;
  }

  /** Kendi şifresini değiştirme. Başarılı olunca backend tüm oturumları kapatır. */
  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>('/api/auth/change-password', { currentPassword, newPassword });
  }

  /** Kullanıcı "Çıkış yap" dediğinde */
  logout(): void {
    const refreshToken = this.session()?.refreshToken;
    if (refreshToken) {
      // Refresh token sunucuda iptal edilir. İstek başarısız olsa da yerelde çıkış yapılır.
      this.http.post('/api/auth/logout', { refreshToken }).subscribe({ error: () => undefined });
    }
    this.clearSession();
    void this.router.navigateByUrl('/login');
  }

  /** Refresh token da geçersizse (süresi doldu, iptal edildi): giriş sayfasına dön */
  sessionExpired(): void {
    if (!this.session()) return; // Aynı anda gelen hatalarda bir kez çalışsın
    const returnUrl = this.router.url;
    this.clearSession();
    void this.router.navigate(['/login'], { queryParams: { returnUrl } });
  }

  private saveSession(res: AuthResponse): void {
    const session: Session = {
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
      user: res.user,
    };
    this.session.set(session);
    this.store.save(session);
  }

  private clearSession(): void {
    this.session.set(null);
    this.store.clear();
  }
}
