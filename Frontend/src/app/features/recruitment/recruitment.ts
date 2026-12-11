import { celebrate, haptic } from '../../shared/motion/motion';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDragPlaceholder, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { HrStore } from '../../core/data/hr-store';
import { Candidate, CandidateStage, Job, STAGES, WorkMode } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

@Component({
  selector: 'hr-recruitment',
  imports: [Icon, Avatar, EmptyState, RelativeTimePipe, CdkDropListGroup, CdkDropList, CdkDrag, CdkDragPlaceholder],
  templateUrl: './recruitment.html',
  styleUrl: './recruitment.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Recruitment {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly stages = STAGES;
  protected readonly modes: WorkMode[] = ['Remoto', 'Híbrido', 'Presencial'];
  protected readonly jobId = signal<string | null>(null);
  protected readonly dragging = signal<string | null>(null);
  protected readonly over = signal<CandidateStage | null>(null);

  private readonly jobDialog = viewChild.required<ElementRef<HTMLDialogElement>>('jobDialog');
  private readonly candidateDialog = viewChild.required<ElementRef<HTMLDialogElement>>('candidateDialog');

  protected readonly openJobs = computed(() => this.store.jobs.items().filter((j) => j.status !== 'closed'));

  protected readonly columns = computed(() => {
    const job = this.jobId();
    const list = this.store.candidates.items().filter((c) => !job || c.jobId === job);
    return STAGES.map((s) => ({ ...s, items: list.filter((c) => c.stage === s.id) }));
  });

  protected jobTitle(id: string): string {
    return this.store.jobs.byId(id)?.title ?? 'Vacante';
  }

  protected countFor(job: Job): number {
    return this.store.candidates.items().filter((c) => c.jobId === job.id && c.stage !== 'hired').length;
  }

  protected stars(n: number): number[] {
    return [1, 2, 3, 4, 5].map((i) => (i <= n ? 1 : 0));
  }

  // ---------------------------------------------------------------- arrastrar y soltar (Angular CDK)

  protected onDragStart(c: Candidate): void {
    this.dragging.set(c.id);
    haptic(8);
  }

  protected onDrop(event: CdkDragDrop<CandidateStage, CandidateStage, Candidate>): void {
    this.over.set(null);
    this.dragging.set(null);
    if (event.previousContainer !== event.container) this.moveTo(event.item.data.id, event.container.data);
  }

  /** Alternativa accesible al arrastre: mover con botones o teclado. */
  protected shift(c: Candidate, dir: 1 | -1): void {
    const idx = STAGES.findIndex((s) => s.id === c.stage) + dir;
    if (idx >= 0 && idx < STAGES.length) this.moveTo(c.id, STAGES[idx].id);
  }

  private moveTo(id: string, stage: CandidateStage): void {
    const c = this.store.candidates.byId(id);
    if (!c || c.stage === stage) return;
    const prev = c.stage;
    this.store.candidates.update(id, { stage });
    if (stage === 'hired' && this.tenant.isEnabled('people')) {
      this.hire(c);
      return;
    }
    const label = STAGES.find((s) => s.id === stage)!.label;
    this.toast.show(stage === 'hired' ? `🎉 ¡${c.name} se une al equipo!` : `${c.name} → ${label}`, 'success', {
      label: 'Deshacer',
      run: () => this.store.candidates.update(id, { stage: prev }),
    });
  }

  /** Contratar crea a la persona en el directorio e inicia su incorporación. */
  private hire(c: Candidate): void {
    const { employee, courses, created } = this.store.hireCandidate(c);
    celebrate();
    const extra = courses ? ` y ${courses} ${courses === 1 ? 'curso asignado' : 'cursos asignados'}` : '';
    this.toast.show(
      created ? `🎉 ¡${c.name} se une al equipo! Ya aparece en el directorio${extra}.` : `🎉 ¡${c.name} se une al equipo!`,
      'success',
      { label: 'Ver perfil', run: () => this.router.navigate(['/app/personas', employee.id]) },
    );
  }

  // ---------------------------------------------------------------- formularios

  protected openJobForm(): void {
    this.jobDialog().nativeElement.showModal();
  }

  protected openCandidateForm(): void {
    if (!this.openJobs().length) {
      this.toast.show('Primero crea una vacante.', 'info');
      this.openJobForm();
      return;
    }
    this.candidateDialog().nativeElement.showModal();
  }

  protected createJob(form: HTMLFormElement): void {
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;
    const job = this.store.jobs.add({
      title,
      department: String(data.get('department')),
      location: String(data.get('location') || 'Remoto'),
      mode: data.get('mode') as WorkMode,
      status: 'open',
      openedAt: new Date().toISOString().slice(0, 10),
    });
    form.reset();
    this.jobDialog().nativeElement.close();
    this.jobId.set(job.id);
    this.toast.show(`Vacante “${job.title}” publicada`);
  }

  protected createCandidate(form: HTMLFormElement): void {
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    if (!name) return;
    this.store.candidates.add({
      name,
      email: String(data.get('email') ?? ''),
      jobId: String(data.get('jobId')),
      source: String(data.get('source') || 'Sitio web'),
      stage: 'applied',
      rating: 3,
      appliedAt: new Date().toISOString().slice(0, 10),
    });
    form.reset();
    this.candidateDialog().nativeElement.close();
    this.toast.show(`${name} agregado al proceso`);
  }

  protected toggleJob(job: Job): void {
    this.store.jobs.update(job.id, { status: job.status === 'open' ? 'paused' : 'open' });
  }
}
