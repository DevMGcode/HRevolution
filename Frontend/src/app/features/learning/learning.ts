import { Spotlight } from '../../shared/ui/spotlight';
import { celebrate } from '../../shared/motion/motion';
import { MatTabsModule } from '@angular/material/tabs';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { Course, Enrollment, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { ShortDatePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

const CATEGORIES = ['Inducción', 'Cumplimiento', 'Liderazgo', 'Habilidades digitales', 'Habilidades blandas', 'Técnico'];

/**
 * Formación: catálogo de cursos, asignación a personas o equipos completos,
 * seguimiento de avance y cumplimiento de la formación obligatoria.
 */
@Component({
  selector: 'hr-learning',
  imports: [Spotlight, MatTabsModule, RouterLink, Icon, Avatar, EmptyState, ShortDatePipe],
  templateUrl: './learning.html',
  styleUrl: './learning.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Learning {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);

  protected readonly categories = CATEGORIES;
  protected readonly fullName = fullName;
  protected readonly tab = signal<'mine' | 'catalog' | 'compliance'>('mine');
  protected readonly assigning = signal<Course | null>(null);
  protected readonly assignDept = signal<string>('__all');

  private readonly courseDialog = viewChild.required<ElementRef<HTMLDialogElement>>('courseDialog');
  private readonly assignDialog = viewChild.required<ElementRef<HTMLDialogElement>>('assignDialog');

  protected readonly myEnrollments = computed(() => {
    const me = this.store.me();
    return this.store.enrollments
      .items()
      .filter((en) => en.employeeId === me?.id)
      .map((en) => ({ en, course: this.store.courses.byId(en.courseId) }))
      .filter((x): x is { en: Enrollment; course: Course } => !!x.course)
      .sort((a, b) => Number(a.en.progress === 100) - Number(b.en.progress === 100));
  });

  protected readonly catalog = computed(() =>
    this.store.courses.items().map((c) => {
      const list = this.store.enrollments.items().filter((en) => en.courseId === c.id);
      const done = list.filter((en) => en.progress === 100).length;
      return { course: c, enrolled: list.length, done, rate: list.length ? Math.round((done / list.length) * 100) : 0 };
    }),
  );

  /** Cumplimiento de cursos obligatorios por persona. */
  protected readonly compliance = computed(() => {
    const mandatory = this.store.courses.items().filter((c) => c.mandatory);
    return this.store.employees.items().map((e) => {
      const rows = mandatory.map((c) => this.store.enrollments.items().find((en) => en.courseId === c.id && en.employeeId === e.id));
      const done = rows.filter((r) => r?.progress === 100).length;
      return { employee: e, rows, done, total: mandatory.length };
    });
  });

  protected readonly mandatoryCourses = computed(() => this.store.courses.items().filter((c) => c.mandatory));

  protected readonly stats = computed(() => {
    const all = this.store.enrollments.items();
    const done = all.filter((e) => e.progress === 100);
    const hours = done.reduce((s, en) => s + (this.store.courses.byId(en.courseId)?.hours ?? 0), 0);
    const comp = this.compliance();
    const fully = comp.filter((c) => c.total > 0 && c.done === c.total).length;
    return {
      hours,
      completed: done.length,
      compliance: comp.length ? Math.round((fully / comp.length) * 100) : 0,
    };
  });

  protected setProgress(en: Enrollment, value: number): void {
    const progress = Math.max(0, Math.min(100, value));
    this.store.enrollments.update(en.id, {
      progress,
      completedAt: progress === 100 ? new Date().toISOString() : null,
    });
    if (progress === 100) {
      this.toast.show('🎓 ¡Curso completado! Bien hecho.');
      celebrate();
    }
  }

  protected openCourseForm(): void {
    this.courseDialog().nativeElement.showModal();
  }

  protected createCourse(form: HTMLFormElement): void {
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;
    const course = this.store.courses.add({
      title,
      category: String(data.get('category')),
      hours: Math.max(1, Number(data.get('hours')) || 1),
      description: String(data.get('description') ?? '').trim(),
      mandatory: data.get('mandatory') === 'on',
      createdAt: new Date().toISOString(),
    });
    form.reset();
    this.courseDialog().nativeElement.close();
    this.toast.show(`Curso “${course.title}” creado`, 'success', { label: 'Asignar', run: () => this.openAssign(course) });
  }

  protected openAssign(course: Course): void {
    this.assigning.set(course);
    this.assignDept.set('__all');
    this.assignDialog().nativeElement.showModal();
  }

  protected assign(): void {
    const course = this.assigning();
    if (!course) return;
    const dept = this.assignDept();
    const already = new Set(this.store.enrollments.items().filter((en) => en.courseId === course.id).map((en) => en.employeeId));
    const targets = this.store.employees
      .items()
      .filter((e) => (dept === '__all' || e.department === dept) && !already.has(e.id));
    const due = new Date();
    due.setDate(due.getDate() + 30);
    for (const e of targets) {
      this.store.enrollments.add({ courseId: course.id, employeeId: e.id, progress: 0, dueDate: due.toISOString().slice(0, 10), completedAt: null });
    }
    this.assignDialog().nativeElement.close();
    this.toast.show(targets.length ? `Curso asignado a ${targets.length} ${targets.length === 1 ? 'persona' : 'personas'}` : 'Todas esas personas ya tenían el curso', targets.length ? 'success' : 'info');
  }

  protected removeCourse(course: Course): void {
    if (!confirm(`¿Eliminar el curso “${course.title}” y su historial de avance?`)) return;
    this.store.enrollments.items().filter((en) => en.courseId === course.id).forEach((en) => this.store.enrollments.remove(en.id));
    this.store.courses.remove(course.id);
    this.toast.show('Curso eliminado', 'info');
  }
}
