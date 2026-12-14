import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { storage, slugify, uid } from '../storage';
import { DEFAULT_LEAVE_POLICIES, presetById } from './industry.presets';
import { MODULE_CATALOG, ModuleDefinition } from './modules.catalog';
import { IndustryId, ModuleId, TenantConfig, UserPreferences } from './tenant.model';

const TENANTS_KEY = 'hrv.tenants';
const ACTIVE_KEY = 'hrv.activeTenant';
const PREFS_KEY = 'hrv.prefs';
const USER_KEY = 'hrv.user';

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

/**
 * Los espacios de prueba creados antes de existir la marca "demo" se
 * reconocen por los correos de ejemplo (nombre@<slug>.co) en su directorio.
 */
function markLegacyDemo(t: TenantConfig): TenantConfig {
  if (t.demo !== undefined) return t;
  const people = storage.get<{ email?: string }[]>(`hrv.data.${t.id}.employees`, []);
  const sample = people.filter((p) => p.email?.endsWith(`@${t.slug}.co`)).length;
  return { ...t, demo: sample >= 5 };
}

/** Nombres de las empresas de ejemplo que cambiaron: [nombre y slug anteriores, nombre y slug nuevos]. */
const RENAMED_DEMOS: [string, string, string, string][] = [['Nébula Labs', 'nebula-labs', 'Prisma Digital', 'prisma-digital']];

/**
 * Las demos creadas con un nombre de ejemplo antiguo toman el nombre nuevo en
 * todas partes: nombre, lema, textos de ejemplo (comunicados, metas, cursos) y
 * correos del directorio (nombre@<slug>.co). Solo toca espacios de prueba.
 */
export function renameLegacyDemo(t: TenantConfig): TenantConfig {
  if (!t.demo) return t;
  const raw = JSON.stringify(t);
  const hit = RENAMED_DEMOS.find(([oldName, oldSlug]) => raw.includes(oldName) || t.slug === oldSlug);
  if (!hit) return t;
  const [oldName, oldSlug, name, slug] = hit;
  const swap = (text: string) => text.split(oldName).join(name).split(`@${oldSlug}.co`).join(`@${slug}.co`);
  for (const key of storage.keys(`hrv.data.${t.id}.`)) {
    const data = storage.get<unknown>(key, null);
    if (data === null) continue;
    const before = JSON.stringify(data);
    const after = swap(before);
    if (after !== before) storage.set(key, JSON.parse(after));
  }
  const renamed = JSON.parse(swap(raw)) as TenantConfig;
  return { ...renamed, slug: renamed.slug === oldSlug ? slug : renamed.slug };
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
  /** Espacio de prueba: se marca desde el inicio para que nunca se sincronice. */
  demo?: boolean;
}

/**
 * Fuente única de verdad sobre la organización activa.
 * Permite tener varios espacios de trabajo (una consultora que administra
 * varias empresas, por ejemplo) y cambiar entre ellos sin recargar.
 */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly document = inject(DOCUMENT);

  readonly tenants = signal<TenantConfig[]>(storage.get<TenantConfig[]>(TENANTS_KEY, []).map(migrateTenant).map(markLegacyDemo).map(renameLegacyDemo));
  /** Cuenta con sesión iniciada (correo en minúsculas) o null si no hay sesión. */
  readonly account = signal<string | null>(storage.get<{ email?: string } | null>(USER_KEY, null)?.email?.trim().toLowerCase() ?? null);
  /**
   * Espacios reales de la cuenta actual (sin los de prueba). Otra cuenta que
   * use el mismo navegador no ve ni toca estos espacios.
   */
  readonly ownTenants = computed(() => {
    const acc = this.account();
    return this.tenants().filter((t) => !t.demo && (acc ? t.owner === acc : !t.owner));
  });
  /** Espacios de prueba con datos de ejemplo. */
  readonly demoTenants = computed(() => this.tenants().filter((t) => t.demo));
  /** Espacio recién creado que aún no existe en el servidor: no se sincroniza todavía. */
  readonly pendingPublish = signal<string | null>(null);
  readonly activeId = signal<string | null>(storage.get<string | null>(ACTIVE_KEY, null));
  readonly prefs = signal<UserPreferences>(
    storage.get<UserPreferences>(PREFS_KEY, { theme: 'system', density: 'comfortable', sidebarCollapsed: false }),
  );

  readonly current = computed<TenantConfig | null>(() => {
    const list = [...this.ownTenants(), ...this.demoTenants()];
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
    this.dedupeDemos();
    this.claimLegacy();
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

  create(input: NewTenantInput, activate = true): TenantConfig {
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
      ...(input.demo ? { demo: true } : this.account() ? { owner: this.account()! } : {}),
    };

    this.tenants.update((list) => [...list, tenant]);
    if (activate) this.activeId.set(tenant.id);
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

  /** La sesión cambió: se muestran solo los espacios de esa cuenta. */
  setAccount(email: string | null): void {
    this.account.set(email?.trim().toLowerCase() || null);
    this.claimLegacy();
  }

  /**
   * Espacios creados antes de que existiera el dueño: pasan a la cuenta que
   * los creó, es decir, la primera persona con correo de su directorio. Si no
   * tienen a nadie con correo, los toma la cuenta que inicia sesión.
   */
  private claimLegacy(): void {
    const acc = this.account();
    if (!acc) return;
    const claim = this.tenants().filter((t) => {
      if (t.demo || t.owner) return false;
      const withEmail = storage.get<{ email?: string }[]>(`hrv.data.${t.id}.employees`, []).filter((e) => e.email);
      return !withEmail.length || withEmail.at(-1)!.email!.toLowerCase() === acc;
    });
    if (claim.length) this.tenants.update((list) => list.map((t) => (claim.includes(t) ? { ...t, owner: acc } : t)));
  }

  switchTo(id: string): void {
    this.activeId.set(id);
  }

  /**
   * Tras iniciar sesión: abre un espacio real (nunca la demo), preferiblemente
   * uno donde esa cuenta ya hace parte del directorio. Devuelve false si la
   * persona aún no tiene espacios propios.
   */
  openAccountSpace(email: string): boolean {
    const own = this.ownTenants();
    if (!own.length) return false;
    const mail = email.trim().toLowerCase();
    const isMember = (t: TenantConfig) =>
      storage.get<{ email?: string }[]>(`hrv.data.${t.id}.employees`, []).some((e) => e.email?.toLowerCase() === mail);
    const current = this.current();
    const target = current && !current.demo && isMember(current) ? current : (own.find(isMember) ?? own[0]);
    this.switchTo(target.id);
    return true;
  }

  /**
   * Deja una sola demo por sector: las copias repetidas (de versiones
   * anteriores, que creaban una nueva en cada clic) se eliminan con sus datos
   * de ejemplo. Se conserva la que está abierta o, si no, la más reciente.
   */
  private dedupeDemos(): void {
    const keep = new Map<string, TenantConfig>();
    for (const t of this.demoTenants()) {
      const prev = keep.get(t.industry);
      if (!prev || t.id === this.activeId() || (prev.id !== this.activeId() && t.createdAt > prev.createdAt)) keep.set(t.industry, t);
    }
    const extra = this.demoTenants().filter((t) => keep.get(t.industry) !== t);
    for (const t of extra) storage.keys(`hrv.data.${t.id}.`).forEach((k) => storage.remove(k));
    if (extra.length) this.tenants.update((list) => list.filter((t) => !extra.includes(t)));
  }

  /**
   * Con API: los espacios reales los dicta el servidor. Se quitan del
   * navegador los que no pertenecen a la cuenta (p. ej. de otra persona que
   * usó este equipo) y se agregan los que faltan. Las demos no se tocan.
   */
  syncOwnFromServer(orgs: TenantConfig[]): void {
    const allowed = new Set(orgs.map((o) => o.slug));
    for (const t of this.ownTenants().filter((t) => !allowed.has(t.slug))) this.remove(t.id);
    const missing = orgs.filter((o) => !this.tenants().some((t) => t.slug === o.slug));
    const owner = this.account() ?? undefined;
    if (missing.length) this.tenants.update((list) => [...list, ...missing.map((o) => ({ ...o, demo: false, owner }))]);
  }

  /** Al cerrar sesión con API: el navegador olvida los espacios reales y sus datos. */
  forgetOwnSpaces(): void {
    for (const t of this.ownTenants()) this.remove(t.id);
  }

  /** Borra todos los espacios de prueba; si el activo era uno, pasa a un espacio real. */
  removeDemos(): void {
    for (const t of this.demoTenants()) this.remove(t.id);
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
