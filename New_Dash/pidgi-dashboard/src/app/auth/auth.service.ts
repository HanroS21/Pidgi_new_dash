import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { API } from '../core/api.service';

const TOKEN_KEY = 'pidgi_token';
const USER_KEY = 'pidgi_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenSig = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));

  readonly username = signal<string | null>(sessionStorage.getItem(USER_KEY));
  readonly isLoggedIn = computed(() => !!this.tokenSig());

  get token(): string | null {
    return this.tokenSig();
  }

  login(username: string, password: string) {
    return this.http.post<{ token: string; username: string }>(`${API}/login`, { username, password }).pipe(
      tap((r) => {
        sessionStorage.setItem(TOKEN_KEY, r.token);
        sessionStorage.setItem(USER_KEY, r.username);
        this.tokenSig.set(r.token);
        this.username.set(r.username);
      }),
    );
  }

  /** Clears the session and reloads at /login so no data from the old session stays in memory. */
  logout(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    window.location.assign('/login');
  }
}
