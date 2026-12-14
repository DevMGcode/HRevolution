import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { AppConfigService } from '../config/app-config';
import { storage, uid } from '../storage';
import { localIsoDate } from '../dates';
import { TenantService } from '../tenant/tenant.service';
import { ToastService } from '../../shared/ui/toast.service';
import { Collection, SyncContext } from './collection';
import {
  Announcement,
  Candidate,
  CompanyDocument,
  Course,
  Employee,
  Enrollment,
  Job,
  Kudos,
  LeaveRequest,
  Objective,
  ProfileChange,
  fullName,
} from './models';
import { buildDemoData } from './seed';

const TOKEN_KEY = 'hrv.token';
/** Datos laborales que quedan en el historial (los mismos que audita el API). */
const AUDITED_FIELDS = [
  'firstName', 'lastName', 'secondLastName', 'email', 'role', 'department',
  'managerId', 'status', 'location', 'startDate', 'group', 'admin',
] as const;
const STATUS_TEXT: Record<Employee['status'], string> = { active: 'Activo', onboarding: 'En ingreso', leave: 'De licencia' };
/** Cada cuánto se refrescan los datos del servidor con la pestaña abierta. */
const AUTO_REFRESH_MS = 2.5 * 60_000;

@Injectable({ providedIn: 'root' })
export class HrStore {
  private readonly tenant = inject(TenantService);
  private readonly config = inject(AppConfigService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  private readonly sync: SyncContext = {
    http: inject(HttpClient),
    apiUrl: () => this.config.apiUrl,
    // Las demos viven solo en el navegador: nunca se envían ni se piden al servidor.
    tenantSlug: () => {
      const t = this.tenant.current();
      return t && !t.demo && t.id !== this.tenant.pendingPublish() ? t.slug : null;
    },
    token: () => storage.get<string | null>(TOKEN_KEY, null),
    onRejected: (message) => this.toast.show(message, 'danger'),
  };

  readonly employees = new Collection<Employee>('employees', this.sync);
  readonly jobs = new Collection<Job>('jobs', this.sync);
  readonly candidates = new Collection<Candidate>('candidates', this.sync);
  readonly leaves = new Collection<LeaveRequest>('leave-requests', this.sync);
  readonly objectives = new Collection<Objective>('objectives', this.sync);
  readonly kudos = new Collection<Kudos>('kudos', this.sync);
  readonly announcements = new Collection<Announcement>('announcements', this.sync);
  readonly courses = new Collection<Course>('courses', this.sync);
  readonly enrollments = new Collection<Enrollment>('enrollments', this.sync);
  readonly documents = new Collection<CompanyDocument>('documents', this.sync);

  private readonly all = [
    this.employees,
    this.jobs,
    this.candidates,
    this.leaves,
    this.objectives,
    this.kudos,
    this.announcements,
    this.courses,
    this.enrollments,
    this.documents,
  ];

  /** Persona que usa la app en esta organización (se guarda por organización). */
  private readonly meId = signal<string | null>(null);
  readonly me = computed(() => {
    const list = this.employees.items();
    // Primero, la persona del directorio con el correo de la cuenta que inició sesión.
    const email = this.tenant.current()?.demo ? undefined : this.auth.user()?.email.toLowerCase();
    const byAccount = email ? list.find((e) => e.email.toLowerCase() === email) : undefined;
    // Sin sesión: la elegida en este espacio o, por defecto, la cuenta original
    // (las altas nuevas se insertan al inicio, la más antigua queda al final).
    return byAccount ?? list.find((e) => e.id === this.meId()) ?? list.at(-1) ?? null;
  });

  readonly upcomingBirthdays = computed(() => {
    const today = new Date();
    const key = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayKey = key(today);
    return this.employees
      .items()
      .filter((e) => e.birthday)
      .map((e) => ({ employee: e, sortKey: e.birthday! >= todayKey ? e.birthday! : `z${e.birthday}` }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .slice(0, 5)
      .map((x) => x.employee);
  });

  readonly onLeaveToday = computed(() => {
    const today = localIsoDate();
    return this.leaves
      .items()
      .filter((l) => l.status === 'approved' && l.from <= today && l.to >= today)
      .map((l) => this.employees.byId(l.employeeId))
      .filter((e): e is Employee => !!e);
  });

  constructor() {
    effect(() => {
      const id = this.tenant.current()?.id ?? null;
      untracked(() => this.prepare(id));
    });

    this.startAutoRefresh();

    // Quien inicia sesión hace parte del equipo: si su correo no está en el
    // directorio de este espacio, se agrega una vez. Se espera a que el
    // directorio tenga datos para no duplicar a alguien que aún no llega del API.
    effect(() => {
      const user = this.auth.user();
      const tenant = this.tenant.current();
      const list = this.employees.items();
      if (!user || !tenant || tenant.demo || !list.length) return;
      const email = user.email.toLowerCase();
      if (list.some((e) => e.email.toLowerCase() === email)) return;
      untracked(() => this.addAccount(user.name, user.email, tenant.departments[0] ?? ''));
    });
  }

  /** Agrega al directorio a quien inició sesión (p. ej. al crear un espacio vacío). */
  linkAccount(): void {
    const user = this.auth.user();
    const tenant = this.tenant.current();
    if (!user || !tenant) return;
    this.ensureLoaded(tenant.id);
    const email = user.email.toLowerCase();
    if (this.employees.items().some((e) => e.email.toLowerCase() === email)) return;
    this.addAccount(user.name, user.email, tenant.departments[0] ?? '');
  }

  private addAccount(name: string, email: string, department: string): void {
    const [firstName, ...rest] = (name.trim() || email.split('@')[0]).split(/\s+/);
    const employee = this.employees.add({
      firstName,
      lastName: rest.join(' '),
      email,
      role: 'Administrador',
      department,
      location: '',
      managerId: null,
      startDate: new Date().toISOString().slice(0, 10),
      status: 'active',
      skills: [],
    });
    this.setMe(employee.id);
  }

  /**
   * Garantiza que las colecciones apunten a la organización indicada.
   * Necesario cuando se escriben datos justo después de crear/cambiar
   * de organización, antes de que el efecto reactivo alcance a correr.
   */
  private ensureLoaded(id: string | null = this.tenant.current()?.id ?? null): void {
    for (const c of this.all) if (c.loadedFor !== id) c.load(id);
  }

  /**
   * Con servidor conectado, los datos se vuelven a pedir cada pocos minutos
   * mientras la pestaña está a la vista, y al volver a ella. Así los avisos
   * (una solicitud nueva, una aprobación) llegan sin recargar.
   */
  private startAutoRefresh(): void {
    if (typeof document === 'undefined') return;
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || !this.sync.tenantSlug()) return;
      last = Date.now();
      for (const c of this.all) c.refresh();
    };
    setInterval(refresh, AUTO_REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      if (Date.now() - last > 60_000) refresh();
    });
  }

  /**
   * Deja listos los datos y la persona de la organización actual. Los guards
   * de ruta lo llaman antes de decidir por rol, porque corren antes que los efectos.
   */
  prepare(id: string | null = this.tenant.current()?.id ?? null): void {
    this.ensureLoaded(id);
    this.meId.set(id ? storage.get<string | null>(`hrv.me.${id}`, null) : null);
  }

  /** Define qué persona del directorio es quien usa la app. */
  setMe(employeeId: string): void {
    const tenantId = this.tenant.current()?.id;
    if (!tenantId) return;
    storage.set(`hrv.me.${tenantId}`, employeeId);
    this.meId.set(employeeId);
  }

  /** Historial de cambios laborales de una persona (lo más reciente primero). */
  async history(employeeId: string): Promise<ProfileChange[]> {
    const slug = this.sync.tenantSlug();
    if (!slug) return this.localHistory().filter((c) => c.employeeId === employeeId);
    const headers = new HttpHeaders({ 'X-Organization': slug, Authorization: `Token ${this.sync.token()}` });
    return firstValueFrom(
      this.sync.http.get<ProfileChange[]>(`${this.sync.apiUrl()}/employees/${employeeId}/history/`, { headers }),
    );
  }

  /**
   * Sin servidor (demo), el historial se arma aquí al guardar. Con servidor
   * lo registra el API, que es la fuente confiable.
   */
  logChanges(before: Employee, patch: Partial<Employee>): void {
    if (this.sync.tenantSlug()) return;
    const me = this.me();
    const by = me ? fullName(me) : 'Administrador';
    const at = new Date().toISOString();
    const label = (field: string, value: unknown): string => {
      if (field === 'managerId') return value ? fullName(this.employees.byId(value as string)) : '';
      if (field === 'admin') return value ? 'Administrador' : 'Sin acceso de administrador';
      if (field === 'status') return STATUS_TEXT[value as Employee['status']] ?? String(value ?? '');
      return String(value ?? '');
    };
    const changes = AUDITED_FIELDS.filter((f) => f in patch && label(f, patch[f]) !== label(f, before[f])).map((f) => ({
      id: uid(),
      employeeId: before.id,
      field: f,
      from: label(f, before[f]),
      to: label(f, patch[f]),
      by,
      at,
    }));
    if (!changes.length) return;
    const key = this.historyKey();
    if (key) storage.set(key, [...changes, ...this.localHistory()].slice(0, 500));
  }

  private historyKey(): string | null {
    const id = this.tenant.current()?.id;
    return id ? `hrv.data.${id}.history` : null;
  }

  private localHistory(): (ProfileChange & { employeeId: string })[] {
    const key = this.historyKey();
    return key ? storage.get<(ProfileChange & { employeeId: string })[]>(key, []) : [];
  }

  /** Crea (o reutiliza) la invitación para conectar a una persona con su cuenta. Solo administradores. */
  invite(employeeId: string): Promise<{ token: string; email: string; expiresAt: string; alreadyMember: boolean; emailed?: boolean }> {
    const slug = this.sync.tenantSlug();
    if (!slug) return Promise.reject(new Error('Las invitaciones necesitan un espacio conectado al servidor.'));
    const headers = new HttpHeaders({ 'X-Organization': slug, Authorization: `Token ${this.sync.token()}` });
    return firstValueFrom(
      this.sync.http.post<{ token: string; email: string; expiresAt: string; alreadyMember: boolean; emailed?: boolean }>(
        `${this.sync.apiUrl()}/employees/${employeeId}/invite/`,
        {},
        { headers },
      ),
    );
  }

  nameOf(id: string | null | undefined): string {
    return fullName(this.employees.byId(id));
  }

  /**
   * Incorporación: inscribe a la persona en todos los cursos obligatorios
   * (Formación) con fecha límite a 30 días. Devuelve cuántos se asignaron.
   */
  onboard(employeeId: string): number {
    const due = new Date();
    due.setDate(due.getDate() + 30);
    const dueDate = due.toISOString().slice(0, 10);
    const taken = new Set(this.enrollments.items().filter((e) => e.employeeId === employeeId).map((e) => e.courseId));
    const pending = this.courses.items().filter((c) => c.mandatory && !taken.has(c.id));
    for (const c of pending) this.enrollments.add({ courseId: c.id, employeeId, progress: 0, dueDate, completedAt: null });
    return pending.length;
  }

  /**
   * Reclutamiento → Personas: convierte a un candidato contratado en
   * colaborador "en incorporación" y lo inscribe en la formación obligatoria.
   * Si ya existe alguien con ese correo, lo reutiliza.
   */
  hireCandidate(candidate: Candidate): { employee: Employee; courses: number; created: boolean } {
    const email = candidate.email.trim().toLowerCase();
    const existing = this.employees.items().find((e) => e.email.toLowerCase() === email);
    if (existing) return { employee: existing, courses: 0, created: false };
    const job = this.jobs.byId(candidate.jobId);
    const [firstName, ...rest] = candidate.name.trim().split(/\s+/);
    const employee = this.employees.add({
      firstName,
      lastName: rest.join(' '),
      email: candidate.email,
      role: job?.title ?? 'Nuevo ingreso',
      department: job?.department ?? this.tenant.current()?.departments[0] ?? '',
      location: job?.location ?? '',
      managerId: null,
      startDate: new Date().toISOString().slice(0, 10),
      status: 'onboarding',
      skills: [],
    });
    return { employee, courses: this.onboard(employee.id), created: true };
  }

  seedDemo(): void {
    const tenant = this.tenant.current();
    if (!tenant) return;
    this.ensureLoaded(tenant.id);
    const data = buildDemoData(tenant);
    // Los datos de ejemplo marcan el espacio como demo: la cuenta real no se mezcla.
    this.tenant.update({ demo: true });
    this.employees.replaceAll(data.employees);
    this.jobs.replaceAll(data.jobs);
    this.candidates.replaceAll(data.candidates);
    this.leaves.replaceAll(data.leaves);
    this.objectives.replaceAll(data.objectives);
    this.kudos.replaceAll(data.kudos);
    this.announcements.replaceAll(data.announcements);
    this.courses.replaceAll(data.courses);
    this.enrollments.replaceAll(data.enrollments);
    this.documents.replaceAll(data.documents);
    const me = data.employees.at(-1);
    if (me) this.setMe(me.id);
    void this.pushDemo();
  }

  /** Con API configurado, sube la demo respetando dependencias (personas primero). */
  private async pushDemo(): Promise<void> {
    if (!this.config.apiUrl) return;
    let failed = 0;
    for (const c of this.all) failed += await c.pushAll();
    if (failed) console.warn(`[HRevolution] ${failed} registros de ejemplo no se pudieron sincronizar`);
  }

  clearAll(): void {
    this.ensureLoaded();
    this.all.forEach((c) => c.replaceAll([]));
  }

  setToken(token: string | null): void {
    if (token) storage.set(TOKEN_KEY, token);
    else storage.remove(TOKEN_KEY);
  }
}
