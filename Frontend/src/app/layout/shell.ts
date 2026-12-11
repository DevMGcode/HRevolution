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

@Component({
  selector: 'hr-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatTooltipModule, MatRippleModule, Icon, Avatar, BrandMark, CommandPalette],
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

  protected readonly paletteOpen = signal(false);
  protected readonly switcherOpen = signal(false);
  protected readonly mobileOpen = signal(false);
  protected readonly collapsed = computed(() => this.tenant.prefs().sidebarCollapsed);
  protected readonly org = computed(() => this.tenant.current()!);
  protected readonly meName = computed(() => {
    const me = this.store.me();
    return me ? fullName(me) : 'Administrador';
  });
  protected readonly isMac = /Mac|iPhone|iPad/.test(navigator.platform);

  /** Tres módulos principales para la barra inferior en celulares. */
  protected readonly quickModules = computed(() =>
    this.tenant.enabledModules().filter((m) => m.available).slice(0, 3),
  );

  protected readonly pendingLeaves = computed(
    () => this.store.leaves.items().filter((l) => l.status === 'pending').length,
  );

  protected readonly themeIcon = computed(() =>
    ({ light: 'sun', dark: 'moon', system: 'monitor' })[this.tenant.prefs().theme],
  );

  protected readonly themeLabel = computed(
    () => ({ light: 'Tema claro', dark: 'Tema oscuro', system: 'Tema del sistema' })[this.tenant.prefs().theme],
  );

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
