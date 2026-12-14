import { inject } from '@angular/core';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { CanMatchFn, Route, Router, Routes } from '@angular/router';
import { ModuleId } from '../core/tenant/tenant.model';
import { TenantService } from '../core/tenant/tenant.service';
import { Access } from '../core/auth/access';
import { HrStore } from '../core/data/hr-store';

/** Si la empresa desactivó el módulo, o el rol no lo incluye, la ruta deja de existir. */
const moduleGuard: CanMatchFn = (route: Route) => {
  const id = route.data?.['module'] as ModuleId;
  inject(HrStore).prepare();
  const allowed = inject(TenantService).isEnabled(id) && inject(Access).canSeeModule(id);
  return allowed || inject(Router).createUrlTree(['/app']);
};

const moduleRoute = (path: string, module: ModuleId, loadComponent: Route['loadComponent']): Route => ({
  path,
  data: { module },
  canMatch: [moduleGuard],
  loadComponent,
});

/**
 * Rutas internas de la app. Se cargan bajo demanda junto con la
 * configuración de Angular Material, que así no pesa en la página de inicio.
 */
export const SHELL_ROUTES: Routes = [
  // "Tu año" ocupa toda la pantalla, por eso vive fuera del marco de la app.
  { path: 'tu-ano', loadComponent: () => import('../features/wrapped/wrapped').then((m) => m.Wrapped) },
  {
    path: '',
    loadComponent: () => import('./shell').then((m) => m.Shell),
    providers: [
      // Fechas nativas en español de Colombia.
      provideNativeDateAdapter(),
      { provide: MAT_DATE_LOCALE, useValue: 'es-CO' },
    ],
    children: [
      { path: '', loadComponent: () => import('../features/dashboard/dashboard').then((m) => m.Dashboard) },
      moduleRoute('personas', 'people', () => import('../features/people/people').then((m) => m.People)),
      moduleRoute('personas/:id', 'people', () => import('../features/people/profile').then((m) => m.Profile)),
      moduleRoute('reclutamiento', 'recruitment', () =>
        import('../features/recruitment/recruitment').then((m) => m.Recruitment),
      ),
      moduleRoute('ausencias', 'timeoff', () => import('../features/timeoff/timeoff').then((m) => m.TimeOff)),
      moduleRoute('desempeno', 'performance', () =>
        import('../features/performance/performance').then((m) => m.Performance),
      ),
      moduleRoute('reconocimientos', 'recognition', () =>
        import('../features/recognition/recognition').then((m) => m.Recognition),
      ),
      moduleRoute('comunicados', 'announcements', () =>
        import('../features/announcements/announcements').then((m) => m.Announcements),
      ),
      moduleRoute('formacion', 'learning', () => import('../features/learning/learning').then((m) => m.Learning)),
      moduleRoute('documentos', 'documents', () => import('../features/documents/documents').then((m) => m.Documents)),
      moduleRoute('analitica', 'analytics', () => import('../features/analytics/analytics').then((m) => m.Analytics)),
      { path: 'logros', loadComponent: () => import('../features/achievements/achievements').then((m) => m.Achievements) },
      { path: 'oficina', loadComponent: () => import('../features/office/office').then((m) => m.Office) },
      {
        path: 'configuracion',
        loadComponent: () => import('../features/settings/settings').then((m) => m.Settings),
      },
      {
        path: 'modulos/:id',
        loadComponent: () => import('../features/coming-soon/coming-soon').then((m) => m.ComingSoon),
      },
    ],
  },
];
