import { CountUp } from '../../shared/ui/count-up';
import { Swipe } from '../../shared/ui/swipe';
import { PulseOrb } from './pulse';
import { Spotlight } from '../../shared/ui/spotlight';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { LeaveRequest, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { Avatar } from '../../shared/ui/avatar';
import { Icon } from '../../shared/ui/icon';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { ToastService } from '../../shared/ui/toast.service';

@Component({
  selector: 'hr-dashboard',
  imports: [PulseOrb, Swipe, RouterLink, Icon, Avatar, RelativeTimePipe, Spotlight, CountUp],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  /** Solo quien decide ausencias (líder o administrador) ve la bandeja de aprobación. */
  protected readonly canApprove = computed(() => this.access.isAdmin() || this.access.hasTeam());
  private readonly toast = inject(ToastService);

  protected readonly fullName = fullName;
  protected readonly org = computed(() => this.tenant.current()!);
  protected readonly terms = this.tenant.terms;

  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  });

  protected readonly today = new Intl.DateTimeFormat('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  protected readonly firstName = computed(() => this.store.me()?.firstName ?? '');

  protected readonly stats = computed(() => {
    const t = this.terms();
    const out: { label: string; value: number; icon: string; link: string; hint: string }[] = [];
    if (this.tenant.isEnabled('people')) {
      const onboarding = this.store.employees.items().filter((e) => e.status === 'onboarding').length;
      out.push({ label: t.employees, value: this.store.employees.count(), icon: 'users', link: '/app/personas', hint: onboarding ? `${onboarding} en proceso de ingreso` : 'Directorio completo' });
    }
    if (this.tenant.isEnabled('recruitment') && this.access.canRecruit()) {
      const open = this.store.jobs.items().filter((j) => j.status === 'open').length;
      out.push({ label: 'Vacantes abiertas', value: open, icon: 'briefcase', link: '/app/reclutamiento', hint: `${this.store.candidates.count()} candidatos en proceso` });
    }
    if (this.tenant.isEnabled('timeoff') && this.canApprove()) {
      out.push({ label: 'Solicitudes pendientes', value: this.pending().length, icon: 'calendar', link: '/app/ausencias', hint: `${this.store.onLeaveToday().length} fuera hoy` });
    }
    if (this.tenant.isEnabled('recognition')) {
      out.push({ label: t.kudos, value: this.store.kudos.count(), icon: 'sparkles', link: '/app/reconocimientos', hint: 'Cultura en movimiento' });
    }
    return out;
  });

  /** Solicitudes que esta persona puede decidir: las de su equipo, o todas si administra. */
  protected readonly pending = computed(() => this.store.leaves.items().filter((l) => this.access.canDecide(l)));

  protected readonly byDepartment = computed(() => {
    const counts = new Map<string, number>();
    for (const e of this.store.employees.items()) counts.set(e.department, (counts.get(e.department) ?? 0) + 1);
    const max = Math.max(1, ...counts.values());
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count, pct: Math.round((count / max) * 100) }));
  });

  protected readonly pinned = computed(
    () => this.store.announcements.items().find((a) => a.pinned) ?? this.store.announcements.items()[0],
  );

  protected readonly latestKudos = computed(() => this.store.kudos.items().slice(0, 3));

  protected readonly companyObjective = computed(() => {
    const o = this.store.objectives.items().find((x) => x.scope === 'company');
    if (!o) return null;
    const avg = Math.round(o.keyResults.reduce((s, k) => s + k.progress, 0) / Math.max(1, o.keyResults.length));
    return { ...o, avg };
  });

  /** Tareas personales que vienen de Formación y Documentos. */
  protected readonly myTodos = computed(() => {
    const me = this.store.me();
    if (!me) return [];
    const todos: { icon: string; label: string; meta: string; link: string }[] = [];
    if (this.tenant.isEnabled('documents'))
      for (const d of this.store.documents.items())
        if (d.requiresAck && !d.acknowledgedBy.includes(me.id))
          todos.push({ icon: 'file', label: `Leer “${d.title}”`, meta: d.category, link: '/app/documentos' });
    if (this.tenant.isEnabled('learning'))
      for (const en of this.store.enrollments.items())
        if (en.employeeId === me.id && en.progress < 100) {
          const c = this.store.courses.byId(en.courseId);
          if (c) todos.push({ icon: 'graduation', label: c.title, meta: `${en.progress}% completado`, link: '/app/formacion' });
        }
    return todos.slice(0, 5);
  });

  protected policyName(l: LeaveRequest): string {
    return this.org().leavePolicies.find((p) => p.id === l.policyId)?.name ?? 'Ausencia';
  }

  protected decide(l: LeaveRequest, status: 'approved' | 'rejected'): void {
    this.store.leaves.update(l.id, { status });
    this.toast.show(status === 'approved' ? 'Solicitud aprobada' : 'Solicitud rechazada', status === 'approved' ? 'success' : 'info', {
      label: 'Deshacer',
      run: () => this.store.leaves.update(l.id, { status: 'pending' }),
    });
  }

  protected birthdayLabel(mmdd: string | undefined): string {
    if (!mmdd) return '';
    const [m, d] = mmdd.split('-').map(Number);
    const now = new Date();
    const date = new Date(now.getFullYear(), m - 1, d);
    const todayKey = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (mmdd === todayKey) return '¡Hoy! 🎂';
    return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(date);
  }
}
