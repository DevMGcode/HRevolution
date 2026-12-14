import { CountUp } from '../../shared/ui/count-up';
import { localIsoDate } from '../../core/dates';
import { Spotlight } from '../../shared/ui/spotlight';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HrStore } from '../../core/data/hr-store';
import { STAGES, fullName, legalName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { downloadCsv } from './csv';

interface Bar {
  label: string;
  value: number;
  color?: string;
}

type Period = 30 | 90 | 365;

const STATUS_LABEL = { active: 'Activos', onboarding: 'En incorporación', leave: 'De licencia' } as const;
const LEAVE_STATUS = { pending: 'Pendiente', approved: 'Aprobada', rejected: 'Rechazada' } as const;

/**
 * Analítica e informes: indicadores calculados en vivo con los datos de
 * todos los módulos y exportación a CSV (Excel) o PDF.
 */
@Component({
  selector: 'hr-analytics',
  imports: [Icon, MatMenuModule, MatTooltipModule, Spotlight, CountUp],
  templateUrl: './analytics.html',
  styleUrl: './analytics.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Analytics {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly toast = inject(ToastService);

  protected readonly period = signal<Period>(90);
  protected readonly periods: { id: Period; label: string }[] = [
    { id: 30, label: '30 días' },
    { id: 90, label: 'Trimestre' },
    { id: 365, label: 'Año' },
  ];
  protected readonly generatedAt = new Date();

  private readonly since = computed(() => {
    const d = new Date();
    d.setDate(d.getDate() - this.period());
    return d.toISOString();
  });

  protected readonly people = computed(() => this.store.employees.items());

  protected readonly headcount = computed(() => this.people().length);

  protected readonly byStatus = computed<Bar[]>(() =>
    (Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((s, i) => ({
      label: STATUS_LABEL[s],
      value: this.people().filter((e) => e.status === s).length,
      color: ['var(--brand)', 'var(--accent)', 'var(--warning)'][i],
    })),
  );

  protected readonly byDepartment = computed<Bar[]>(() => {
    const map = new Map<string, number>();
    for (const e of this.people()) map.set(e.department, (map.get(e.department) ?? 0) + 1);
    return [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  });

  /** Antigüedad promedio en años. */
  protected readonly tenure = computed(() => {
    const list = this.people().filter((e) => e.startDate);
    if (!list.length) return 0;
    const now = Date.now();
    const years = list.reduce((s, e) => s + (now - new Date(e.startDate).getTime()) / 31_557_600_000, 0);
    return Math.round((years / list.length) * 10) / 10;
  });

  protected readonly newHires = computed(() => this.people().filter((e) => e.startDate >= this.since().slice(0, 10)).length);

  protected readonly funnel = computed<Bar[]>(() => {
    const list = this.store.candidates.items();
    // Embudo acumulado: quien está en "oferta" ya pasó por todas las etapas anteriores.
    return STAGES.map((s, i) => ({
      label: s.label,
      value: list.filter((c) => STAGES.findIndex((x) => x.id === c.stage) >= i).length,
    }));
  });

  protected readonly conversion = computed(() => {
    const f = this.funnel();
    return f[0]?.value ? Math.round((f.at(-1)!.value / f[0].value) * 100) : 0;
  });

  protected readonly openJobs = computed(() => this.store.jobs.items().filter((j) => j.status === 'open').length);

  protected readonly leaveByPolicy = computed<Bar[]>(() => {
    const since = this.since().slice(0, 10);
    const approved = this.store.leaves.items().filter((l) => l.status === 'approved' && l.to >= since);
    return (this.tenant.current()?.leavePolicies ?? []).map((p) => ({
      label: p.name,
      value: approved.filter((l) => l.policyId === p.id).reduce((s, l) => s + l.days, 0),
      color: p.color,
    }));
  });

  protected readonly absenceDays = computed(() => this.leaveByPolicy().reduce((s, b) => s + b.value, 0));

  /** Tasa de ausentismo: días ausentes / días laborables disponibles del periodo. */
  protected readonly absenteeism = computed(() => {
    const available = this.headcount() * Math.round((this.period() * 5) / 7);
    return available ? Math.round((this.absenceDays() / available) * 1000) / 10 : 0;
  });

  protected readonly kudosByValue = computed<Bar[]>(() => {
    const since = this.since();
    const list = this.store.kudos.items().filter((k) => k.createdAt >= since);
    return (this.tenant.current()?.values ?? []).map((v) => ({ label: v, value: list.filter((k) => k.value === v).length }));
  });

  protected readonly kudosTotal = computed(() => this.kudosByValue().reduce((s, b) => s + b.value, 0));

  /** Porcentaje de personas que recibieron al menos un reconocimiento en el periodo. */
  protected readonly recognitionReach = computed(() => {
    const since = this.since();
    const ids = new Set(this.store.kudos.items().filter((k) => k.createdAt >= since).map((k) => k.toId));
    return this.headcount() ? Math.round((ids.size / this.headcount()) * 100) : 0;
  });

  protected readonly okr = computed(() => {
    const list = this.store.objectives.items().map((o) => {
      const krs = o.keyResults;
      return krs.length ? krs.reduce((s, k) => s + k.progress, 0) / krs.length : 0;
    });
    const avg = list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0;
    return {
      avg,
      onTrack: list.filter((p) => p >= 70).length,
      atRisk: list.filter((p) => p >= 40 && p < 70).length,
      behind: list.filter((p) => p < 40).length,
      total: list.length,
    };
  });

  protected readonly learning = computed(() => {
    const en = this.store.enrollments.items();
    const mandatory = new Set(this.store.courses.items().filter((c) => c.mandatory).map((c) => c.id));
    const mand = en.filter((e) => mandatory.has(e.courseId));
    const today = localIsoDate();
    return {
      completion: en.length ? Math.round((en.filter((e) => e.progress === 100).length / en.length) * 100) : 0,
      compliance: mand.length ? Math.round((mand.filter((e) => e.progress === 100).length / mand.length) * 100) : 100,
      overdue: mand.filter((e) => e.progress < 100 && e.dueDate && e.dueDate < today).length,
      hours: en
        .filter((e) => e.progress === 100)
        .reduce((s, e) => s + (this.store.courses.byId(e.courseId)?.hours ?? 0), 0),
    };
  });

  protected readonly docs = computed(() => {
    const list = this.store.documents.items().filter((d) => d.requiresAck);
    const total = list.length * this.headcount();
    const done = list.reduce((s, d) => s + d.acknowledgedBy.length, 0);
    return { rate: total ? Math.round((done / total) * 100) : 100, pending: total - done };
  });

  protected readonly highlights = computed(() => {
    const out: { tone: 'success' | 'warning' | 'info'; text: string }[] = [];
    const t = this.tenant.terms();
    const on = (m: Parameters<TenantService['isEnabled']>[0]) => this.tenant.isEnabled(m);
    if (on('learning') && this.learning().overdue)
      out.push({ tone: 'warning', text: `${this.learning().overdue} cursos obligatorios están vencidos.` });
    if (on('documents') && this.docs().rate < 80)
      out.push({ tone: 'warning', text: `La lectura de documentos obligatorios está en ${this.docs().rate}%.` });
    if (on('performance') && this.okr().behind)
      out.push({ tone: 'warning', text: `${this.okr().behind} objetivos van por debajo del 40%.` });
    if (on('timeoff') && this.absenteeism() > 5)
      out.push({ tone: 'warning', text: `El ausentismo (${this.absenteeism()}%) supera el 5% recomendado.` });
    if (on('recognition')) {
      const who = t.employees.toLowerCase();
      out.push(
        this.recognitionReach() >= 50
          ? { tone: 'success', text: `El ${this.recognitionReach()}% de ${who} recibió reconocimiento en el periodo.` }
          : { tone: 'info', text: `Solo el ${this.recognitionReach()}% de ${who} fue reconocido: impulsa los ${t.kudos.toLowerCase()}.` },
      );
    }
    if (on('recruitment') && this.conversion())
      out.push({ tone: 'info', text: `De cada 100 postulantes, ${this.conversion()} terminan contratados.` });
    if (!out.length) out.push({ tone: 'success', text: 'Todo en orden: no hay alertas para este periodo.' });
    return out;
  });

  protected max(bars: Bar[]): number {
    return Math.max(1, ...bars.map((b) => b.value));
  }

  protected donut(bars: Bar[]): string {
    const total = bars.reduce((s, b) => s + b.value, 0) || 1;
    let acc = 0;
    const stops = bars.map((b) => {
      const from = (acc / total) * 100;
      acc += b.value;
      return `${b.color} ${from}% ${(acc / total) * 100}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }

  // ── Informes ─────────────────────────────────────────────────────────
  private fileName(name: string): string {
    return `${this.tenant.current()?.slug ?? 'hrevolution'}-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  }

  protected exportPeople(): void {
    const s = this.store;
    downloadCsv(
      this.fileName('personas'),
      ['Nombre completo', 'Correo', 'Celular', 'Cargo', this.tenant.terms().department, this.tenant.terms().manager, 'Ubicación', 'Ingreso', 'Estado', 'Habilidades'],
      this.people().map((e) => [legalName(e), e.email, e.phone ?? '', e.role, e.department, e.managerId ? s.nameOf(e.managerId) : '', e.location, e.startDate, STATUS_LABEL[e.status], e.skills.join(' | ')]),
    );
    this.toast.show('Informe de personas descargado');
  }

  protected exportLeaves(): void {
    const policies = new Map((this.tenant.current()?.leavePolicies ?? []).map((p) => [p.id, p.name]));
    downloadCsv(
      this.fileName('ausencias'),
      ['Persona', 'Tipo', 'Desde', 'Hasta', 'Días', 'Estado', 'Motivo'],
      this.store.leaves.items().map((l) => [this.store.nameOf(l.employeeId), policies.get(l.policyId) ?? l.policyId, l.from, l.to, l.days, LEAVE_STATUS[l.status], l.reason]),
    );
    this.toast.show('Informe de ausencias descargado');
  }

  protected exportLearning(): void {
    const s = this.store;
    downloadCsv(
      this.fileName('formacion'),
      ['Persona', 'Curso', 'Obligatorio', 'Horas', 'Avance %', 'Fecha límite', 'Completado'],
      s.enrollments.items().map((en) => {
        const c = s.courses.byId(en.courseId);
        return [s.nameOf(en.employeeId), c?.title ?? '', c?.mandatory ? 'Sí' : 'No', c?.hours ?? 0, en.progress, en.dueDate ?? '', en.completedAt?.slice(0, 10) ?? ''];
      }),
    );
    this.toast.show('Informe de formación descargado');
  }

  protected exportRecruitment(): void {
    const s = this.store;
    downloadCsv(
      this.fileName('reclutamiento'),
      ['Candidato', 'Correo', 'Vacante', 'Etapa', 'Calificación', 'Fuente', 'Postulación'],
      s.candidates.items().map((c) => [c.name, c.email, s.jobs.byId(c.jobId)?.title ?? '', STAGES.find((x) => x.id === c.stage)?.label ?? c.stage, c.rating, c.source, c.appliedAt.slice(0, 10)]),
    );
    this.toast.show('Informe de reclutamiento descargado');
  }

  protected exportDocuments(): void {
    const s = this.store;
    const rows: (string | number)[][] = [];
    for (const d of s.documents.items().filter((x) => x.requiresAck))
      for (const e of s.employees.items()) rows.push([d.title, d.category, fullName(e), d.acknowledgedBy.includes(e.id) ? 'Leído' : 'Pendiente']);
    downloadCsv(this.fileName('documentos'), ['Documento', 'Categoría', 'Persona', 'Estado'], rows);
    this.toast.show('Informe de documentos descargado');
  }

  protected print(): void {
    window.print();
  }
}
