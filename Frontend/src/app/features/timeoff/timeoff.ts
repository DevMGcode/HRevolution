import { MatTabsModule } from '@angular/material/tabs';
import { Swipe } from '../../shared/ui/swipe';
import { DateRange, MatDatepickerModule } from '@angular/material/datepicker';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { localIsoDate } from '../../core/dates';
import { isHoliday } from '../../core/holidays';
import { LeaveRequest, LeaveStatus, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { RelativeTimePipe, ShortDatePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

/** Días hábiles (lunes a viernes) entre dos fechas, ambas incluidas. */
export function businessDays(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (end < start) return 0;
  let days = 0;
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay();
    // Ni fines de semana ni festivos de Colombia descuentan días del saldo.
    if (wd !== 0 && wd !== 6 && !isHoliday(localIsoDate(d))) days++;
  }
  return days;
}

const STATUS: Record<LeaveStatus, { label: string; tone: string }> = {
  pending: { label: 'Pendiente', tone: 'warning' },
  approved: { label: 'Aprobada', tone: 'success' },
  rejected: { label: 'Rechazada', tone: 'danger' },
};

@Component({
  selector: 'hr-timeoff',
  imports: [Swipe, MatTabsModule, RouterLink, Icon, Avatar, EmptyState, ShortDatePipe, RelativeTimePipe, MatDatepickerModule],
  templateUrl: './timeoff.html',
  styleUrl: './timeoff.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeOff {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly toast = inject(ToastService);
  protected readonly access = inject(Access);
  private readonly router = inject(Router);

  readonly nueva = input<string>();

  protected readonly status = STATUS;
  protected readonly fullName = fullName;
  protected readonly filter = signal<LeaveStatus | 'all'>('pending');
  protected readonly from = signal(localIsoDate(new Date()));
  protected readonly to = signal(localIsoDate(new Date()));
  protected readonly days = computed(() => businessDays(this.from(), this.to()));

  // Selector de rango (Angular Material): primer clic = inicio, segundo = fin.
  protected readonly pickingEnd = signal(false);
  protected readonly range = computed(
    () => new DateRange<Date>(toDate(this.from()), this.pickingEnd() ? null : toDate(this.to())),
  );
  protected readonly calendarStart = computed(() => toDate(this.from()));

  protected pick(d: Date | null): void {
    if (!d) return;
    const iso = localIsoDate(d);
    if (this.pickingEnd() && iso >= this.from()) {
      this.to.set(iso);
      this.pickingEnd.set(false);
    } else {
      this.from.set(iso);
      this.to.set(iso);
      this.pickingEnd.set(true);
    }
  }

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly policies = computed(() => this.tenant.current()?.leavePolicies ?? []);

  protected readonly balances = computed(() => {
    const me = this.store.me();
    const year = String(new Date().getFullYear());
    return this.policies()
      .filter((p) => p.daysPerYear > 0)
      .map((p) => {
        const used = this.store.leaves
          .items()
          .filter((l) => l.employeeId === me?.id && l.policyId === p.id && l.status === 'approved' && l.from.startsWith(year))
          .reduce((s, l) => s + l.days, 0);
        return { ...p, used, left: Math.max(0, p.daysPerYear - used), pct: Math.min(100, (used / p.daysPerYear) * 100) };
      });
  });

  /**
   * Solicitudes que ve cada rol: el administrador todas; el líder las suyas y
   * las de su equipo; el colaborador solo las suyas. (El calendario de abajo
   * sí muestra a todo el equipo, pero sin motivos.)
   */
  private readonly visible = computed(() =>
    this.store.leaves
      .items()
      .filter((l) => this.access.isAdmin() || this.access.isMe(l.employeeId) || this.access.isMyReport(l.employeeId)),
  );

  protected readonly scopeNote = computed(() => {
    if (this.access.isAdmin()) return 'Como administrador ves y decides todas las solicitudes.';
    if (this.access.hasTeam()) return 'Ves tus solicitudes y las de tu equipo; tú decides las de tu equipo.';
    return 'Ves tus solicitudes. Las revisa tu líder o un administrador.';
  });

  /** Quién revisará las solicitudes propias. */
  protected readonly approverName = computed(() => {
    const manager = this.store.employees.byId(this.access.me()?.managerId);
    return manager ? manager.firstName : 'un administrador';
  });

  protected readonly list = computed(() => {
    const f = this.filter();
    return this.visible()
      .filter((l) => f === 'all' || l.status === f)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  protected readonly counts = computed(() => {
    const items = this.visible();
    return {
      pending: items.filter((l) => l.status === 'pending').length,
      approved: items.filter((l) => l.status === 'approved').length,
      rejected: items.filter((l) => l.status === 'rejected').length,
      all: items.length,
    };
  });

  /** Próximos 14 días con las personas ausentes en cada uno. */
  protected readonly upcoming = computed(() => {
    const approved = this.store.leaves.items().filter((l) => l.status !== 'rejected');
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const iso = localIsoDate(d);
      return {
        iso,
        day: d.getDate(),
        weekday: new Intl.DateTimeFormat('es-CO', { weekday: 'short' }).format(d).replace('.', ''),
        weekend: d.getDay() === 0 || d.getDay() === 6 || isHoliday(iso),
        holiday: isHoliday(iso),
        people: approved.filter((l) => l.from <= iso && l.to >= iso),
      };
    });
  });

  constructor() {
    effect(() => {
      if (this.nueva()) queueMicrotask(() => this.openForm());
    });
  }

  protected policy(id: string) {
    return this.policies().find((p) => p.id === id);
  }

  protected openForm(): void {
    this.pickingEnd.set(false);
    this.dialog().nativeElement.showModal();
  }

  protected submit(form: HTMLFormElement): void {
    const data = new FormData(form);
    // El selector está bloqueado para quien no administra: la solicitud es propia.
    const employeeId = this.access.isAdmin() ? String(data.get('employeeId') ?? '') : (this.access.me()?.id ?? '');
    if (!employeeId || this.days() === 0) {
      this.toast.show('Revisa las fechas: deben incluir al menos un día hábil.', 'danger');
      return;
    }
    this.store.leaves.add({
      employeeId,
      policyId: String(data.get('policyId')),
      from: this.from(),
      to: this.to(),
      days: this.days(),
      reason: String(data.get('reason') ?? '').trim(),
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    this.dialog().nativeElement.close();
    this.filter.set('pending');
    this.toast.show('Solicitud enviada. Te avisaremos cuando la revisen.');
    this.router.navigate([], { queryParams: {} });
  }

  /** "Aprobada por Valentina · hace 2 h" (o solo el estado si es un dato antiguo). */
  protected decision(l: LeaveRequest): string {
    const label = STATUS[l.status].label;
    if (!l.decidedBy) return label;
    const who = this.access.isMe(l.decidedBy) ? 'ti' : (this.store.employees.byId(l.decidedBy)?.firstName ?? 'un administrador');
    return `${label} por ${who}`;
  }

  protected withdraw(l: LeaveRequest): void {
    this.store.leaves.remove(l.id);
    this.toast.show('Retiraste la solicitud', 'info');
  }

  protected decide(l: LeaveRequest, status: LeaveStatus): void {
    if (!this.access.canDecide(l)) return;
    // En la demo se registra aquí; con servidor, este lo vuelve a fijar con la cuenta real.
    this.store.leaves.update(l.id, { status, decidedBy: this.access.me()?.id ?? null, decidedAt: new Date().toISOString() });
    this.toast.show(`Solicitud ${STATUS[status].label.toLowerCase()}`, status === 'approved' ? 'success' : 'info', {
      label: 'Deshacer',
      run: () => this.store.leaves.update(l.id, { status: 'pending', decidedBy: null, decidedAt: null }),
    });
  }
}

/** "2026-12-10" → Date local (sin desfase de zona horaria). */
function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
