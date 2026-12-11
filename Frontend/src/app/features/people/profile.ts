import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { morphTarget } from '../../shared/motion/morph';
import { Router, RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { fullName, legalName } from '../../core/data/models';
import { uid } from '../../core/storage';
import { TenantService } from '../../core/tenant/tenant.service';
import { ShortDatePipe, RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { STATUS_LABEL } from './people';
import { PersonDraft, PersonForm } from './person-form';

const MAX_PHOTO_BYTES = 600 * 1024;

/**
 * Perfil de la persona. Evolución del "Módulo 1 · Perfiles" original:
 * conserva la tarjeta del colaborador con el cargo superpuesto, la foto,
 * estado y fase, los accesos a redes sociales y las tarjetas de
 * Habilidades y Metas, ahora conectadas a datos reales y editables.
 */
@Component({
  selector: 'hr-profile',
  imports: [RouterLink, Avatar, Icon, EmptyState, PersonForm, ShortDatePipe, RelativeTimePipe],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly id = input.required<string>();

  protected readonly terms = this.tenant.terms;
  protected readonly status = STATUS_LABEL;
  protected readonly fullName = fullName;
  protected readonly newSkill = signal('');
  protected readonly newGoal = signal('');

  private readonly form = viewChild.required(PersonForm);

  /** Nombre de transición compartida con la tarjeta del directorio (efecto morph). */
  protected morphName(name: string): string | null {
    return morphTarget() === this.id() ? name : null;
  }

  protected readonly person = computed(() => this.store.employees.byId(this.id()) ?? null);
  protected readonly legal = computed(() => (this.person() ? legalName(this.person()!) : ''));
  protected readonly manager = computed(() => this.store.employees.byId(this.person()?.managerId));
  protected readonly reports = computed(() =>
    this.store.employees.items().filter((e) => e.managerId === this.id()),
  );

  protected readonly tenure = computed(() => {
    const start = this.person()?.startDate;
    if (!start) return '';
    const months = Math.max(0, Math.floor((Date.now() - new Date(start).getTime()) / 2_629_800_000));
    const y = Math.floor(months / 12);
    const m = months % 12;
    if (y === 0) return m <= 1 ? 'Recién llegado' : `${m} meses`;
    return `${y} ${y === 1 ? 'año' : 'años'}${m ? ` y ${m} ${m === 1 ? 'mes' : 'meses'}` : ''}`;
  });

  protected readonly whatsapp = computed(() => {
    const digits = this.person()?.phone?.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : null;
  });

  protected readonly socials = computed(() => {
    const s = this.person()?.social ?? {};
    return [
      { key: 'facebook', label: 'Facebook', icon: 'img/facebookF.png', url: s.facebook },
      { key: 'instagram', label: 'Instagram', icon: 'img/instagramF.png', url: s.instagram },
      { key: 'twitter', label: 'X / Twitter', icon: 'img/twiterF.png', url: s.twitter },
      { key: 'whatsapp', label: 'WhatsApp', icon: 'img/whatsappF.png', url: this.whatsapp() ?? undefined },
    ].filter((x) => !!x.url);
  });

  protected readonly goals = computed(() =>
    this.store.objectives.items().filter((o) => o.ownerId === this.id()),
  );

  protected readonly kudosReceived = computed(() =>
    this.store.kudos.items().filter((k) => k.toId === this.id()),
  );

  protected readonly leaves = computed(() =>
    this.store.leaves.items().filter((l) => l.employeeId === this.id()).slice(0, 4),
  );

  /** Formación de la persona (módulo Formación). */
  protected readonly courses = computed(() =>
    this.store.enrollments
      .items()
      .filter((e) => e.employeeId === this.id())
      .map((en) => ({ en, course: this.store.courses.byId(en.courseId) }))
      .filter((x) => !!x.course)
      .sort((a, b) => a.en.progress - b.en.progress),
  );

  /** Documentos obligatorios que la persona aún no ha confirmado (módulo Documentos). */
  protected readonly pendingDocs = computed(() =>
    this.store.documents.items().filter((d) => d.requiresAck && !d.acknowledgedBy.includes(this.id())),
  );

  protected policyName(id: string): string {
    return this.tenant.current()?.leavePolicies.find((p) => p.id === id)?.name ?? 'Ausencia';
  }

  protected goalProgress(krs: { progress: number }[]): number {
    return Math.round(krs.reduce((s, k) => s + k.progress, 0) / Math.max(1, krs.length));
  }

  protected edit(): void {
    this.form().open();
  }

  protected save(draft: PersonDraft): void {
    this.store.employees.update(this.id(), draft);
    this.toast.show('Perfil actualizado');
  }

  protected addSkill(): void {
    const p = this.person();
    const skill = this.newSkill().trim();
    if (!p || !skill || p.skills.includes(skill)) return;
    this.store.employees.update(p.id, { skills: [...p.skills, skill] });
    this.newSkill.set('');
  }

  protected removeSkill(skill: string): void {
    const p = this.person();
    if (p) this.store.employees.update(p.id, { skills: p.skills.filter((s) => s !== skill) });
  }

  protected addGoal(): void {
    const title = this.newGoal().trim();
    if (!title) return;
    const now = new Date();
    this.store.objectives.add({
      title,
      ownerId: this.id(),
      scope: 'individual',
      quarter: `T${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`,
      keyResults: [{ id: uid(), title: 'Definir primer resultado clave', progress: 0 }],
    });
    this.newGoal.set('');
    this.toast.show('Meta agregada');
  }

  protected onPhoto(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    const p = this.person();
    if (!file || !p) return;
    if (!file.type.startsWith('image/') || file.size > MAX_PHOTO_BYTES) {
      this.toast.show('Usa una imagen de máximo 600 KB.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.store.employees.update(p.id, { photoUrl: reader.result as string });
    reader.readAsDataURL(file);
  }

  protected remove(): void {
    const p = this.person();
    if (!p) return;
    if (!confirm(`¿Eliminar a ${fullName(p)} del directorio? Esta acción no se puede deshacer.`)) return;
    this.store.employees.remove(p.id);
    this.toast.show(`${fullName(p)} fue eliminado del directorio`, 'info');
    this.router.navigateByUrl('/app/personas');
  }
}
