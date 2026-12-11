import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { storage, slugify, uid } from '../storage';
import { DEFAULT_LEAVE_POLICIES, presetById } from './industry.presets';
import { MODULE_CATALOG, ModuleDefinition } from './modules.catalog';
import { IndustryId, ModuleId, TenantConfig, UserPreferences } from './tenant.model';

const TENANTS_KEY = 'hrv.tenants';
const ACTIVE_KEY = 'hrv.activeTenant';
const PREFS_KEY = 'hrv.prefs';

/** Versión del esquema de configuración. Súbela cuando haya que migrar espacios existentes. */
export const TENANT_SCHEMA_VERSION = 2;

/**
 * Actualiza configuraciones guardadas con versiones anteriores.
 * v2: Formación, Documentos y Analítica dejaron de ser "Pronto"; los espacios
 * creados antes los reciben una única vez (luego cada empresa decide).
 */
export function migrateTenant(t: TenantConfig): TenantConfig {
  if ((t.schemaVersion ?? 1) >= TENANT_SCHEMA_VERSION) return t;
  const added: ModuleId[] = ['learning', 'documents', 'analytics'];
  return {
    ...t,
    modules: [...t.modules, ...added.filter((m) => !t.modules.includes(m))],
    schemaVersion: TENANT_SCHEMA_VERSION,
  };
}

export interface NewTenantInput {
  name: string;
  industry: IndustryId;
  size?: string;
  country?: string;
  primary?: string;
  accent?: string;
  logoUrl?: string;
  modules?: ModuleId[];
  employeesLabel?: string;
}

/**
 * Fuente única de verdad sobre la organización activa.
 * Permite tener varios espacios de trabajo (una consultora que administra
 * varias empresas, por ejemplo) y cambiar entre ellos sin recargar.
 */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly document = inject(DOCUMENT);

  readonly tenants = signal<TenantConfig[]>(storage.get<TenantConfig[]>(TENANTS_KEY, []).map(migrateTenant));
  readonly activeId = signal<string | null>(storage.get<string | null>(ACTIVE_KEY, null));
  readonly prefs = signal<UserPreferences>(
    storage.get<UserPreferences>(PREFS_KEY, { theme: 'system', density: 'comfortable', sidebarCollapsed: false }),
  );

  readonly current = computed<TenantConfig | null>(() => {
    const list = this.tenants();
    return list.find((t) => t.id === this.activeId()) ?? list[0] ?? null;
  });

  readonly hasWorkspace = computed(() => this.current() !== null);

  readonly terms = computed(() => this.current()?.terminology ?? presetById('services').terminology);

  readonly enabledModules = computed<ModuleDefinition[]>(() => {
    const enabled = new Set(this.current()?.modules ?? []);
    return MODULE_CATALOG.filter((m) => enabled.has(m.id));
  });

  private readonly systemDark = signal(this.matchDark());

  readonly isDark = computed(() => {
    const mode = this.prefs().theme;
    return mode === 'dark' || (mode === 'system' && this.systemDark());
  });

  constructor() {
    effect(() => storage.set(TENANTS_KEY, this.tenants()));
    effect(() => storage.set(ACTIVE_KEY, this.activeId()));
    effect(() => storage.set(PREFS_KEY, this.prefs()));
    effect(() => this.applyTheme());

    try {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => this.systemDark.set(e.matches));
    } catch {
      /* entorno sin matchMedia */
    }
  }

  isEnabled(id: ModuleId): boolean {
    return this.current()?.modules.includes(id) ?? false;
  }

  create(input: NewTenantInput): TenantConfig {
    const preset = presetById(input.industry);
    const terminology = { ...preset.terminology };
    if (input.employeesLabel?.trim()) {
      terminology.employees = input.employeesLabel.trim();
    }

    const existingSlugs = new Set(this.tenants().map((t) => t.slug));
    let slug = slugify(input.name);
    for (let i = 2; existingSlugs.has(slug); i++) slug = `${slugify(input.name)}-${i}`;

    const tenant: TenantConfig = {
      id: uid('org_'),
      name: input.name.trim(),
      slug,
      tagline: `El lugar donde el equipo de ${input.name.trim()} crece`,
      industry: input.industry,
      country: input.country ?? 'Colombia',
      locale: 'es-CO',
      currency: 'COP',
      size: input.size ?? '11-50',
      branding: {
        primary: input.primary ?? preset.primary,
        accent: input.accent ?? preset.accent,
        logoUrl: input.logoUrl,
        radius: 16,
      },
      modules: input.modules?.length ? input.modules : preset.modules,
      terminology,
      departments: [...preset.departments],
      values: [...preset.values],
      leavePolicies: DEFAULT_LEAVE_POLICIES.map((p) => ({ ...p })),
      createdAt: new Date().toISOString(),
      schemaVersion: TENANT_SCHEMA_VERSION,
    };

    this.tenants.update((list) => [...list, tenant]);
    this.activeId.set(tenant.id);
    return tenant;
  }

  update(patch: Partial<TenantConfig>): void {
    const current = this.current();
    if (!current) return;
    this.tenants.update((list) => list.map((t) => (t.id === current.id ? { ...t, ...patch } : t)));
  }

  toggleModule(id: ModuleId): void {
    const current = this.current();
    if (!current) return;
    const modules = current.modules.includes(id)
      ? current.modules.filter((m) => m !== id)
      : [...current.modules, id];
    this.update({ modules });
  }

  switchTo(id: string): void {
    this.activeId.set(id);
  }

  remove(id: string): void {
    this.tenants.update((list) => list.filter((t) => t.id !== id));
    storage.keys(`hrv.data.${id}.`).forEach((k) => storage.remove(k));
    if (this.activeId() === id) this.activeId.set(this.tenants()[0]?.id ?? null);
  }

  setPrefs(patch: Partial<UserPreferences>): void {
    this.prefs.update((p) => ({ ...p, ...patch }));
  }

  cycleTheme(): void {
    const order: UserPreferences['theme'][] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(this.prefs().theme) + 1) % order.length];
    this.setPrefs({ theme: next });
  }

  exportConfig(): string {
    return JSON.stringify(this.current(), null, 2);
  }

  importConfig(json: string): TenantConfig {
    const parsed = JSON.parse(json) as TenantConfig;
    if (!parsed?.name || !parsed.branding || !Array.isArray(parsed.modules)) {
      throw new Error('El archivo no tiene el formato de configuración de HRevolution.');
    }
    const tenant: TenantConfig = migrateTenant({ ...parsed, id: uid('org_'), createdAt: new Date().toISOString() });
    this.tenants.update((list) => [...list, tenant]);
    this.activeId.set(tenant.id);
    return tenant;
  }

  private applyTheme(): void {
    const root = this.document.documentElement;
    const tenant = this.current();
    const prefs = this.prefs();

    root.dataset['theme'] = this.isDark() ? 'dark' : 'light';
    root.dataset['density'] = prefs.density;

    if (tenant) {
      root.style.setProperty('--brand', tenant.branding.primary);
      root.style.setProperty('--accent', tenant.branding.accent);
      root.style.setProperty('--radius-lg', `${tenant.branding.radius + 8}px`);
      root.style.setProperty('--radius', `${tenant.branding.radius}px`);
      this.document.title = `${tenant.name} · HRevolution`;
      this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tenant.branding.primary);
    } else {
      root.style.removeProperty('--brand');
      root.style.removeProperty('--accent');
      this.document.title = 'HRevolution · La plataforma de personas que se adapta a tu empresa';
    }
  }

  private matchDark(): boolean {
    try {
      return matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  }
}
