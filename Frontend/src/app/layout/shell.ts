import { AuthService } from '../core/auth/auth.service';
import { Access, AccessRole, ROLE_LABEL } from '../core/auth/access';
import { ToastService } from '../shared/ui/toast.service';
import { MatMenuModule } from '@angular/material/menu';
import { MatRippleModule } from '@angular/material/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { HrStore } from '../core/data/hr-store';
import { fullName } from '../core/data/models';
import { TenantService } from '../core/tenant/tenant.service';
import { Avatar } from '../shared/ui/avatar';
import { Icon } from '../shared/ui/icon';
import { BrandMark } from '../shared/ui/brand-mark';
import { CommandPalette } from './command-palette';
import { NotificationBell } from './notification-bell';

@Component({
  selector: 'hr-shell',
  imports: [MatMenuModule, RouterOutlet, RouterLink, RouterLinkActive, MatTooltipModule, MatRippleModule, Icon, Avatar, BrandMark, CommandPalette, NotificationBell],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: {
    '[class.collapsed]': 'collapsed()',
    '[class.mobile-open]': 'mobileOpen()',
    '(document:keydown)': 'onKey($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);
  protected readonly roleLabel = ROLE_LABEL;

  protected readonly paletteOpen = signal(false);
  protected readonly switcherOpen = signal(false);
  protected readonly mobileOpen = signal(false);
  protected readonly collapsed = computed(() => this.tenant.prefs().sidebarCollapsed);
  protected readonly org = computed(() => this.tenant.current()!);
  protected readonly meName = computed(() => {
    const me = this.store.me();
    return me ? fullName(me) : (this.auth.user()?.name ?? 'Administrador');
  });
  /** Rol de quien usa la app en esta organización. */
  protected readonly meDetail = computed(() => {
    // El "Espacio de prueba" ya se indica junto al nombre de la empresa.
    return ROLE_LABEL[this.access.role()];
  });

  /** Módulos activos que el rol de la persona incluye. */
  protected readonly visibleModules = computed(() =>
    this.tenant.enabledModules().filter((m) => this.access.canSeeModule(m.id)),
  );

  /** Demo: recorrer la app con cada rol, tomando una persona de ejemplo que lo tenga. */
  protected readonly demoRoles: AccessRole[] = ['admin', 'lead', 'member'];
  protected viewAs(role: AccessRole): void {
    const people = this.store.employees.items();
    const candidates = people.filter((e) => this.access.roleOf(e) === role);
    // Se mantiene la relación con quien se ve ahora: su líder, o alguien de su equipo.
    // Así se puede pedir una ausencia como colaborador y aprobarla luego como su líder.
    const current = this.access.me();
    const related =
      role === 'lead'
        ? candidates.find((e) => e.id === current?.managerId)
        : role === 'member'
          ? (candidates.find((e) => e.managerId === current?.id) ?? candidates.find((e) => e.managerId))
          : undefined;
    const person = related ?? candidates[0];
    if (!person) {
      this.toast.show(`No hay nadie con rol ${ROLE_LABEL[role]} en este espacio.`, 'info');
      return;
    }
    this.store.setMe(person.id);
    this.toast.show(`Ahora ves la app como ${fullName(person)} (${ROLE_LABEL[role]})`, 'info');
    void this.router.navigateByUrl('/app');
  }
  protected readonly isMac = /Mac|iPhone|iPad/.test(navigator.platform);

  /** Tres módulos principales para la barra inferior en celulares. */
  protected readonly quickModules = computed(() =>
    this.visibleModules().filter((m) => m.available).slice(0, 3),
  );

  /** Solicitudes que esta persona puede decidir (su equipo, o todas si administra). */
  protected readonly pendingLeaves = computed(
    () => this.store.leaves.items().filter((l) => this.access.canDecide(l)).length,
  );

  protected readonly themeIcon = computed(() =>
    ({ light: 'sun', dark: 'moon', system: 'monitor' })[this.tenant.prefs().theme],
  );

  protected readonly themeLabel = computed(
    () => ({ light: 'Tema claro', dark: 'Tema oscuro', system: 'Tema del sistema' })[this.tenant.prefs().theme],
  );

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/session');
  }

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      this.mobileOpen.set(false);
      this.switcherOpen.set(false);
    });
  }

  protected labelFor(id: string, fallback: string): string {
    const terms = this.tenant.terms();
    if (id === 'people') return terms.employees;
    if (id === 'recognition') return terms.kudos;
    return fallback;
  }

  protected toggleSidebar(): void {
    this.tenant.setPrefs({ sidebarCollapsed: !this.collapsed() });
  }

  protected clearDemos(): void {
    const n = this.tenant.demoTenants().length;
    if (!confirm(`Se borrarán ${n} ${n === 1 ? 'espacio' : 'espacios'} de prueba con sus datos de ejemplo. Tus espacios reales no se tocan.`)) return;
    this.tenant.removeDemos();
    this.switcherOpen.set(false);
    void this.router.navigateByUrl(this.tenant.current() ? '/app' : '/');
  }

  protected switchOrg(id: string): void {
    this.tenant.switchTo(id);
    this.switcherOpen.set(false);
    this.router.navigateByUrl('/app');
  }

  protected onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteOpen.update((v) => !v);
    } else if ((event.ctrlKey || event.metaKey) && event.key === '\\') {
      event.preventDefault();
      this.toggleSidebar();
    } else if (event.key === 'Escape') {
      this.switcherOpen.set(false);
      this.mobileOpen.set(false);
    }
  }
}
