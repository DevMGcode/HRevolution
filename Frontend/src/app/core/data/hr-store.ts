import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AppConfigService } from '../config/app-config';
import { storage } from '../storage';
import { TenantService } from '../tenant/tenant.service';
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
  fullName,
} from './models';
import { buildDemoData } from './seed';

const TOKEN_KEY = 'hrv.token';

@Injectable({ providedIn: 'root' })
export class HrStore {
  private readonly tenant = inject(TenantService);
  private readonly config = inject(AppConfigService);

  private readonly sync: SyncContext = {
    http: inject(HttpClient),
    apiUrl: () => this.config.apiUrl,
    tenantSlug: () => this.tenant.current()?.slug ?? null,
    token: () => storage.get<string | null>(TOKEN_KEY, null),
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
    // Las altas nuevas se insertan al inicio: la más antigua (al final) es la cuenta original.
    return list.find((e) => e.id === this.meId()) ?? list.at(-1) ?? null;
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
    const today = new Date().toISOString().slice(0, 10);
    return this.leaves
      .items()
      .filter((l) => l.status === 'approved' && l.from <= today && l.to >= today)
      .map((l) => this.employees.byId(l.employeeId))
      .filter((e): e is Employee => !!e);
  });

  constructor() {
    effect(() => {
      const id = this.tenant.current()?.id ?? null;
      untracked(() => {
        this.ensureLoaded(id);
        this.meId.set(id ? storage.get<string | null>(`hrv.me.${id}`, null) : null);
      });
    });
  }

  /**
   * Garantiza que las colecciones apunten a la organización indicada.
   * Necesario cuando se escriben datos justo después de crear/cambiar
   * de organización, antes de que el efecto reactivo alcance a correr.
   */
  private ensureLoaded(id: string | null = this.tenant.current()?.id ?? null): void {
    for (const c of this.all) if (c.loadedFor !== id) c.load(id);
  }

  /** Define qué persona del directorio es quien usa la app. */
  setMe(employeeId: string): void {
    const tenantId = this.tenant.current()?.id;
    if (!tenantId) return;
    storage.set(`hrv.me.${tenantId}`, employeeId);
    this.meId.set(employeeId);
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
