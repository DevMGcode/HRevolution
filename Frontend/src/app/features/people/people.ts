import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { SpanishPaginatorIntl } from '../../shared/material/paginator-intl';
import { MatRippleModule } from '@angular/material/core';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { Spotlight } from '../../shared/ui/spotlight';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { Employee, EmployeeStatus, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { storage } from '../../core/storage';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { ShortDatePipe } from '../../shared/pipes/relative-time.pipe';
import { PersonDraft, PersonForm } from './person-form';
import { Constellation } from './constellation';
import { morphTarget } from '../../shared/motion/morph';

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
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatButtonToggleModule,
    MatRippleModule,
    Spotlight,
    Avatar,
    Icon,
    EmptyState,
    PersonForm,
    ShortDatePipe,
    Constellation,
  ],
  templateUrl: './people.html',
  styleUrl: './people.scss',
  providers: [{ provide: MatPaginatorIntl, useClass: SpanishPaginatorIntl }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class People {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  /** ?nueva=1 abre el formulario directamente (desde la paleta o el dashboard). */
  readonly nueva = input<string>();

  protected readonly terms = this.tenant.terms;
  protected readonly status = STATUS_LABEL;
  protected readonly fullName = fullName;

  protected readonly query = signal('');
  protected readonly department = signal<string | null>(null);
  protected readonly view = signal<'grid' | 'list' | 'map'>(storage.get('hrv.peopleView', 'grid'));
  protected readonly morph = morphTarget;

  private readonly form = viewChild.required(PersonForm);

  // Vista de lista con Angular Material (tabla ordenable y paginada).
  protected readonly columns = ['name', 'department', 'manager', 'startDate', 'status'];
  protected readonly sort = signal<Sort>({ active: 'name', direction: 'asc' });
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(10);

  protected readonly sorted = computed(() => {
    const { active, direction } = this.sort();
    const list = [...this.filtered()];
    if (!direction) return list;
    const key = (e: Employee): string =>
      active === 'department' ? e.department
      : active === 'manager' ? this.managerName(e)
      : active === 'startDate' ? e.startDate
      : active === 'status' ? STATUS_LABEL[e.status].label
      : fullName(e);
    list.sort((a, b) => key(a).localeCompare(key(b), 'es') * (direction === 'asc' ? 1 : -1));
    return list;
  });

  protected readonly page = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.sorted().slice(start, start + this.pageSize());
  });

  protected onPage(e: PageEvent): void {
    this.pageIndex.set(e.pageIndex);
    this.pageSize.set(e.pageSize);
  }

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

  protected openProfile(id: string): void {
    this.morph.set(id);
    void this.router.navigate(['/app/personas', id]);
  }

  constructor() {
    effect(() => storage.set('hrv.peopleView', this.view()));
    // Al filtrar u ordenar se vuelve a la primera página.
    effect(() => {
      this.filtered();
      this.sort();
      this.pageIndex.set(0);
    });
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

  protected readonly trackById = (_: number, e: Employee) => e.id;

  protected statusOf(e: Employee) {
    return STATUS_LABEL[e.status];
  }

  protected managerName(e: Employee): string {
    return e.managerId ? this.store.nameOf(e.managerId) : '—';
  }
}
