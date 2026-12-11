import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Employee, EmployeeStatus, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { storage } from '../../core/storage';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { ShortDatePipe } from '../../shared/pipes/relative-time.pipe';
import { PersonDraft, PersonForm } from './person-form';

export const STATUS_LABEL: Record<EmployeeStatus, { label: string; tone: string }> = {
  active: { label: 'Activo', tone: 'success' },
  onboarding: { label: 'En ingreso', tone: 'info' },
  leave: { label: 'De licencia', tone: 'warning' },
};

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

@Component({
  selector: 'hr-people',
  imports: [RouterLink, Avatar, Icon, EmptyState, PersonForm, ShortDatePipe],
  templateUrl: './people.html',
  styleUrl: './people.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class People {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  /** ?nueva=1 abre el formulario directamente (desde la paleta o el dashboard). */
  readonly nueva = input<string>();

  protected readonly terms = this.tenant.terms;
  protected readonly status = STATUS_LABEL;
  protected readonly fullName = fullName;

  protected readonly query = signal('');
  protected readonly department = signal<string | null>(null);
  protected readonly view = signal<'grid' | 'list'>(storage.get('hrv.peopleView', 'grid'));

  private readonly form = viewChild.required(PersonForm);

  protected readonly departments = computed(() => {
    const set = new Set(this.store.employees.items().map((e) => e.department));
    return [...set].sort();
  });

  protected readonly filtered = computed(() => {
    const q = normalize(this.query().trim());
    const dept = this.department();
    return this.store.employees
      .items()
      .filter((e) => !dept || e.department === dept)
      .filter((e) => !q || normalize(`${fullName(e)} ${e.role} ${e.email} ${e.skills.join(' ')} ${e.location}`).includes(q))
      .sort((a, b) => fullName(a).localeCompare(fullName(b)));
  });

  constructor() {
    effect(() => storage.set('hrv.peopleView', this.view()));
    effect(() => {
      if (this.nueva()) queueMicrotask(() => this.openNew());
    });
  }

  protected openNew(): void {
    this.form().open();
  }

  protected create(draft: PersonDraft): void {
    const person = this.store.employees.add(draft);
    const courses = this.tenant.isEnabled('learning') ? this.store.onboard(person.id) : 0;
    const extra = courses ? ` · ${courses} ${courses === 1 ? 'curso obligatorio asignado' : 'cursos obligatorios asignados'}` : '';
    this.toast.show(`${fullName(person)} ahora hace parte de ${this.tenant.current()?.name}${extra}`, 'success', {
      label: 'Ver perfil',
      run: () => this.router.navigate(['/app/personas', person.id]),
    });
    this.router.navigate([], { queryParams: {} });
  }

  protected managerName(e: Employee): string {
    return e.managerId ? this.store.nameOf(e.managerId) : '—';
  }
}
