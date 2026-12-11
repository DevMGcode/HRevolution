import { Injectable, computed, inject } from '@angular/core';
import { TenantService } from '../tenant/tenant.service';
import { HrStore } from './hr-store';
import { Employee, fullName } from './models';

/** Insignia que una persona puede desbloquear con lo que ya hace en la plataforma. */
export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'legend';
  xp: number;
  /** Avance hacia la insignia, de 0 a 1. */
  progress: number;
  unlocked: boolean;
  hint: string;
}

export interface PersonStats {
  employee: Employee;
  tenureDays: number;
  kudosGiven: number;
  kudosReceived: number;
  topValue: string | null;
  bestBuddy: Employee | null;
  coursesDone: number;
  coursesActive: number;
  hours: number;
  docsAcked: number;
  docsRequired: number;
  goalsProgress: number;
  leaveDays: number;
  teamSize: number;
}

export interface Level {
  level: number;
  title: string;
  xp: number;
  floor: number;
  next: number;
  progress: number;
}

const DAY = 86_400_000;
const LEVEL_TITLES = ['Semilla', 'Brote', 'Explorador', 'Impulsor', 'Referente', 'Mentor', 'Leyenda'];

export interface Pulse {
  /** Salud general del equipo de 0 a 100. */
  score: number;
  /** Energía (kudos recientes) de 0 a 1. */
  energy: number;
  /** Tensión (ausentismo y pendientes) de 0 a 1. */
  tension: number;
  mood: 'radiante' | 'en forma' | 'estable' | 'tenso';
  signals: { id: string; label: string; value: string; tone: 'good' | 'warn' | 'bad'; route: string }[];
}

/**
 * Lecturas derivadas de los datos de todos los módulos: estadísticas por
 * persona (para "Tu año"), insignias y niveles (logros) y el pulso de la
 * organización. Todo se calcula en el navegador a partir de las colecciones.
 */
@Injectable({ providedIn: 'root' })
export class Insights {
  private readonly store = inject(HrStore);
  private readonly tenant = inject(TenantService);

  statsFor(e: Employee): PersonStats {
    const s = this.store;
    const now = Date.now();
    const given = s.kudos.items().filter((k) => k.fromId === e.id);
    const received = s.kudos.items().filter((k) => k.toId === e.id);
    const values = new Map<string, number>();
    for (const k of received) values.set(k.value, (values.get(k.value) ?? 0) + 1);
    const topValue = [...values.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    const buddies = new Map<string, number>();
    for (const k of given) buddies.set(k.toId, (buddies.get(k.toId) ?? 0) + 1);
    for (const k of received) buddies.set(k.fromId, (buddies.get(k.fromId) ?? 0) + 1);
    const buddyId = [...buddies.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

    const mine = s.enrollments.items().filter((x) => x.employeeId === e.id);
    const done = mine.filter((x) => x.progress >= 100);
    const hours = done.reduce((t, x) => t + (s.courses.byId(x.courseId)?.hours ?? 0), 0);

    const required = s.documents.items().filter((d) => d.requiresAck);
    const goals = s.objectives.items().filter((o) => o.ownerId === e.id);
    const krs = goals.flatMap((o) => o.keyResults);
    const leaveDays = s.leaves
      .items()
      .filter((l) => l.employeeId === e.id && l.status === 'approved')
      .reduce((t, l) => t + l.days, 0);

    return {
      employee: e,
      tenureDays: Math.max(0, Math.floor((now - new Date(e.startDate).getTime()) / DAY)),
      kudosGiven: given.length,
      kudosReceived: received.length,
      topValue,
      bestBuddy: buddyId ? (s.employees.byId(buddyId) ?? null) : null,
      coursesDone: done.length,
      coursesActive: mine.length - done.length,
      hours,
      docsAcked: required.filter((d) => d.acknowledgedBy.includes(e.id)).length,
      docsRequired: required.length,
      goalsProgress: krs.length ? Math.round(krs.reduce((t, k) => t + k.progress, 0) / krs.length) : 0,
      leaveDays,
      teamSize: s.employees.items().filter((x) => x.department === e.department).length,
    };
  }

  badgesFor(st: PersonStats): Badge[] {
    const ratio = (v: number, goal: number) => Math.min(1, goal ? v / goal : 0);
    const years = st.tenureDays / 365;
    const docsAll = st.docsRequired > 0 && st.docsAcked >= st.docsRequired;
    const raw: Omit<Badge, 'unlocked'>[] = [
      { id: 'welcome', name: 'Primer día', description: 'Hiciste parte del equipo.', icon: '🚀', tier: 'bronze', xp: 50, progress: 1, hint: 'Desbloqueada al unirte' },
      { id: 'first-kudos', name: 'Primer aplauso', description: 'Diste tu primer reconocimiento.', icon: '👏', tier: 'bronze', xp: 80, progress: ratio(st.kudosGiven, 1), hint: 'Da 1 kudos' },
      { id: 'loved', name: 'Querido por todos', description: 'Recibiste 3 reconocimientos.', icon: '💜', tier: 'silver', xp: 150, progress: ratio(st.kudosReceived, 3), hint: 'Recibe 3 kudos' },
      { id: 'mentor', name: 'Mentor', description: 'Reconociste a 5 compañeros.', icon: '🧭', tier: 'gold', xp: 250, progress: ratio(st.kudosGiven, 5), hint: 'Da 5 kudos' },
      { id: 'learner', name: 'Mente curiosa', description: 'Completaste tu primer curso.', icon: '📚', tier: 'bronze', xp: 100, progress: ratio(st.coursesDone, 1), hint: 'Termina 1 curso' },
      { id: 'scholar', name: 'Erudito', description: 'Sumaste 10 horas de formación.', icon: '🎓', tier: 'silver', xp: 200, progress: ratio(st.hours, 10), hint: 'Suma 10 h de formación' },
      { id: 'compliant', name: 'Al día', description: 'Leíste todos los documentos obligatorios.', icon: '🛡️', tier: 'silver', xp: 150, progress: docsAll ? 1 : ratio(st.docsAcked, st.docsRequired || 1), hint: 'Confirma todos los documentos' },
      { id: 'goal', name: 'Imparable', description: 'Tus metas superan el 70 % de avance.', icon: '🎯', tier: 'gold', xp: 250, progress: ratio(st.goalsProgress, 70), hint: 'Lleva tus metas al 70 %' },
      { id: 'year', name: 'Un año en la casa', description: 'Cumpliste tu primer aniversario.', icon: '🏡', tier: 'gold', xp: 300, progress: ratio(years, 1), hint: 'Cumple 1 año' },
      { id: 'legend', name: 'Leyenda', description: 'Tres años construyendo esta historia.', icon: '👑', tier: 'legend', xp: 600, progress: ratio(years, 3), hint: 'Cumple 3 años' },
    ];
    return raw.map((b) => ({ ...b, unlocked: b.progress >= 1 }));
  }

  levelFor(badges: Badge[], st: PersonStats): Level {
    const xp =
      badges.filter((b) => b.unlocked).reduce((t, b) => t + b.xp, 0) +
      st.kudosGiven * 20 +
      st.kudosReceived * 25 +
      st.hours * 10 +
      Math.floor(st.tenureDays / 30) * 5;
    // Cada nivel exige un poco más que el anterior.
    let level = 1;
    let floor = 0;
    let step = 250;
    while (xp >= floor + step && level < LEVEL_TITLES.length) {
      floor += step;
      step = Math.round(step * 1.45);
      level++;
    }
    const next = floor + step;
    return { level, title: LEVEL_TITLES[level - 1], xp, floor, next, progress: Math.min(1, (xp - floor) / step) };
  }

  /** Misión semanal del equipo: kudos entregados en los últimos 7 días. */
  readonly mission = computed(() => {
    const since = Date.now() - 7 * DAY;
    const people = this.store.employees.count();
    const goal = Math.max(5, Math.round(people * 0.6));
    const done = this.store.kudos.items().filter((k) => new Date(k.createdAt).getTime() >= since).length;
    return { title: `Entre todos, ${goal} kudos esta semana`, goal, done, progress: Math.min(1, done / goal) };
  });

  readonly ranking = computed(() =>
    this.store.employees
      .items()
      .map((e) => {
        const st = this.statsFor(e);
        const badges = this.badgesFor(st);
        return { employee: e, name: fullName(e), level: this.levelFor(badges, st), badges: badges.filter((b) => b.unlocked).length };
      })
      .sort((a, b) => b.level.xp - a.level.xp),
  );

  readonly pulse = computed<Pulse>(() => {
    const s = this.store;
    const people = Math.max(1, s.employees.count());
    const now = Date.now();
    const recentKudos = s.kudos.items().filter((k) => now - new Date(k.createdAt).getTime() < 30 * DAY).length;
    const recognized = new Set(s.kudos.items().map((k) => k.toId)).size / people;
    const out = s.onLeaveToday().length / people;
    const pending = s.leaves.items().filter((l) => l.status === 'pending').length;
    const mand = s.enrollments.items().filter((x) => s.courses.byId(x.courseId)?.mandatory);
    const training = mand.length ? mand.filter((x) => x.progress >= 100).length / mand.length : 1;
    const req = s.documents.items().filter((d) => d.requiresAck);
    const docs = req.length ? req.reduce((t, d) => t + d.acknowledgedBy.length, 0) / (req.length * people) : 1;
    const enabled = (m: Parameters<TenantService['isEnabled']>[0]) => this.tenant.isEnabled(m);

    const energy = Math.min(1, recentKudos / (people * 0.5) * 0.6 + recognized * 0.4);
    const tension = Math.min(1, out * 3 + Math.min(pending, 6) / 12);
    const score = Math.round(Math.max(0, Math.min(100, 40 + energy * 30 + training * 15 + docs * 15 - tension * 25)));
    const mood: Pulse['mood'] = score >= 80 ? 'radiante' : score >= 65 ? 'en forma' : score >= 45 ? 'estable' : 'tenso';
    const pct = (v: number) => `${Math.round(v * 100)} %`;

    const signals: Pulse['signals'] = [];
    if (enabled('recognition'))
      signals.push({ id: 'kudos', label: 'Reconocidos', value: pct(recognized), tone: recognized > 0.5 ? 'good' : recognized > 0.25 ? 'warn' : 'bad', route: '/app/reconocimientos' });
    if (enabled('timeoff'))
      signals.push({ id: 'leave', label: 'Por aprobar', value: String(pending), tone: pending === 0 ? 'good' : pending < 4 ? 'warn' : 'bad', route: '/app/ausencias' });
    if (enabled('learning'))
      signals.push({ id: 'training', label: 'Formación', value: pct(training), tone: training > 0.7 ? 'good' : training > 0.4 ? 'warn' : 'bad', route: '/app/formacion' });
    if (enabled('documents'))
      signals.push({ id: 'docs', label: 'Documentos', value: pct(docs), tone: docs > 0.7 ? 'good' : docs > 0.4 ? 'warn' : 'bad', route: '/app/documentos' });
    if (enabled('people'))
      signals.push({ id: 'out', label: 'Fuera hoy', value: String(s.onLeaveToday().length), tone: out < 0.1 ? 'good' : out < 0.2 ? 'warn' : 'bad', route: '/app/oficina' });
    return { score, energy, tension, mood, signals };
  });
}
