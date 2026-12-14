import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { TenantService } from './core/tenant/tenant.service';

const workspaceGuard: CanActivateFn = () =>
  inject(TenantService).hasWorkspace() || inject(Router).createUrlTree(['/crear']);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'HRevolution · La plataforma de personas que se adapta a tu empresa',
    loadComponent: () => import('./features/landing/landing').then((m) => m.Landing),
  },
  {
    // Ruta original del módulo de sesión; "ingresar" es su alias en español.
    path: 'session',
    title: 'Iniciar sesión · HRevolution',
    loadComponent: () => import('./features/session/session').then((m) => m.Session),
  },
  { path: 'ingresar', redirectTo: 'session' },
  {
    path: 'restablecer',
    title: 'Crea tu contraseña nueva · HRevolution',
    loadComponent: () => import('./features/session/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'privacidad',
    title: 'Política de tratamiento de datos · HRevolution',
    loadComponent: () => import('./features/legal/privacy').then((m) => m.Privacy),
  },
  {
    path: 'invitacion/:token',
    title: 'Invitación · HRevolution',
    loadComponent: () => import('./features/invitation/invitation').then((m) => m.Invitation),
  },
  // Compatibilidad con la ruta original del Módulo 1 · Perfiles.
  { path: 'perfiles', redirectTo: 'app/personas' },
  {
    path: 'crear',
    title: 'Crea tu espacio · HRevolution',
    loadComponent: () => import('./features/onboarding/onboarding').then((m) => m.Onboarding),
  },
  {
    path: 'app',
    canActivate: [workspaceGuard],
    loadChildren: () => import('./layout/shell.routes').then((m) => m.SHELL_ROUTES),
  },
  {
    path: '404',
    title: 'Página no encontrada · HRevolution',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
  {
    path: '**',
    title: 'Página no encontrada · HRevolution',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];
