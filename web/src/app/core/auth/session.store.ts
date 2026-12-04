import { Injectable } from '@angular/core';
import { User } from './auth.models';

/** Tarayıcıda saklanan oturum */
export interface Session {
  accessToken: string;
  refreshToken: string;
  user: User;
}

/** Tarayıcıda oturumun saklandığı anahtar */
const STORAGE_KEY = 'stok-depo.auth';

/**
 * Oturumun tarayıcıda nerede ve nasıl saklandığı. Saklama yeri değişirse
 * (ör. refresh token'ı çerezde tutmak) yalnızca bu sınıf değişir.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  /** Sayfa yenilendiğinde oturumu geri yükler; yoksa veya bozuksa null */
  read(): Session | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      return null;
    }
  }

  save(session: Session): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
  }
}
