import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API } from '../core/api.service';
import { AuthService } from './auth.service';

const isLogin = (url: string) => url === `${API}/login`;

/** Adds the bearer token to API calls. A 401 marks the session expired so widgets can say so. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token;
  const outgoing =
    token && req.url.startsWith(API) && !isLogin(req.url)
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;
  return next(outgoing).pipe(
    catchError((err) => {
      if (err.status === 401 && !isLogin(req.url)) auth.markExpired();
      return throwError(() => err);
    }),
  );
};

export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService).isLoggedIn() || router.createUrlTree(['/login']);
};

/** Keeps signed-in users off the login page. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return !inject(AuthService).isLoggedIn() || router.createUrlTree(['/']);
};
