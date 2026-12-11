import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Route, Router, Routes } from '@angular/router';
import { ModuleId } from './core/tenant/tenant.model';
import { TenantService } from './core/tenant/tenant.service';

const workspaceGuard: CanActivateFn = () =>
  inject(TenantService).hasWorkspace() || inject(Router).createUrlTree(['/crear']);

/** Si la empresa desactivó el módulo, la ruta deja de existir para ella. */
const moduleGuard: CanMatchFn = (route: Route) => {
  const id = route.data?.['module'] as ModuleId;
  return inject(TenantService).isEnabled(id) || inject(Router).createUrlTree(['/app']);
};

const moduleRoute = (path: string, module: ModuleId, loadComponent: Route['loadComponent']): Route => ({
  path,
  data: { module },
  canMatch: [moduleGuard],
  loadComponent,
});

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
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
      moduleRoute('personas', 'people', () => import('./features/people/people').then((m) => m.People)),
      moduleRoute('personas/:id', 'people', () => import('./features/people/profile').then((m) => m.Profile)),
      moduleRoute('reclutamiento', 'recruitment', () =>
        import('./features/recruitment/recruitment').then((m) => m.Recruitment),
      ),
      moduleRoute('ausencias', 'timeoff', () => import('./features/timeoff/timeoff').then((m) => m.TimeOff)),
      moduleRoute('desempeno', 'performance', () =>
        import('./features/performance/performance').then((m) => m.Performance),
      ),
      moduleRoute('reconocimientos', 'recognition', () =>
        import('./features/recognition/recognition').then((m) => m.Recognition),
      ),
      moduleRoute('comunicados', 'announcements', () =>
        import('./features/announcements/announcements').then((m) => m.Announcements),
      ),
      moduleRoute('formacion', 'learning', () => import('./features/learning/learning').then((m) => m.Learning)),
      moduleRoute('documentos', 'documents', () => import('./features/documents/documents').then((m) => m.Documents)),
      moduleRoute('analitica', 'analytics', () => import('./features/analytics/analytics').then((m) => m.Analytics)),
      {
        path: 'configuracion',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
      {
        path: 'modulos/:id',
        loadComponent: () => import('./features/coming-soon/coming-soon').then((m) => m.ComingSoon),
      },
    ],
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
