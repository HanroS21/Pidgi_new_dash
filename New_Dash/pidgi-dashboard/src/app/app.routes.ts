import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './auth/auth.http';
import { Login } from './auth/login';
import { Dashboard } from './dashboard/dashboard';

export const routes: Routes = [
  { path: 'login', component: Login, canActivate: [guestGuard], title: 'Sign in · Pidgi' },
  { path: '', component: Dashboard, canActivate: [authGuard], title: 'Pidgi dashboard' },
  { path: '**', redirectTo: '' },
];
