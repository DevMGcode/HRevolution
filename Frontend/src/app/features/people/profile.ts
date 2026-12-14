import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { morphTarget } from '../../shared/motion/morph';
import { Router, RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access, ROLE_HINT, ROLE_LABEL } from '../../core/auth/access';
import { PawnLook, ProfileChange, fullName, legalName } from '../../core/data/models';
import { uid } from '../../core/storage';
import { TenantService } from '../../core/tenant/tenant.service';
import { ShortDatePipe, RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Pawn, areaColor, defaultFace } from '../../shared/ui/pawn';
import { ToastService } from '../../shared/ui/toast.service';
import { STATUS_LABEL } from './people';
import { PawnEditor } from './pawn-editor';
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
  imports: [RouterLink, Avatar, Icon, EmptyState, PersonForm, PawnEditor, Pawn, ShortDatePipe, RelativeTimePipe],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly access = inject(Access);
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly roleHint = ROLE_HINT;
  protected readonly org = this.tenant.current;
  protected readonly inviting = signal(false);
  protected readonly inviteUrl = signal<string | null>(null);
  protected readonly inviteEmailed = signal(false);
  /** Historial de cambios laborales: lo ven la persona y los administradores. */
  protected readonly changes = signal<ProfileChange[] | null>(null);
  protected readonly fieldLabel: Record<string, string> = {
    firstName: 'Nombres', lastName: 'Primer apellido', secondLastName: 'Segundo apellido', email: 'Correo',
    role: 'Cargo', department: 'Área', managerId: 'Líder', status: 'Estado', location: 'Ubicación',
    startDate: 'Fecha de ingreso', group: 'Fase', admin: 'Acceso',
  };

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
  protected readonly isMe = computed(() => this.access.isMe(this.id()));
  protected readonly canEdit = computed(() => this.access.canEditProfile(this.id()));
  protected readonly canGoals = computed(() => this.access.canManageGoalsOf(this.id()));
  protected readonly role = computed(() => {
    const p = this.person();
    return p ? this.access.roleOf(p) : 'member';
  });
  protected readonly pawnLook = computed(() => ({ face: defaultFace(this.id()), ...this.person()?.look }));
  /** Las invitaciones necesitan el servidor: en una demo no hay cuentas que conectar. */
  protected readonly canInvite = computed(() => !this.org()?.demo && !this.isMe() && !!this.person()?.email);
  protected readonly legal = computed(() => (this.person() ? legalName(this.person()!) : ''));
  protected readonly manager = computed(() => this.store.employees.byId(this.person()?.managerId));
  protected readonly reports = computed(() =>
    this.store.employees.items().filter((e) => e.managerId === this.id()),
  );

  /** Color del área de la persona, el mismo que tiene en la oficina virtual. */
  protected readonly pawnColor = computed(() =>
    areaColor(
      this.store.employees.items().map((e) => e.department),
      this.person()?.department ?? '',
    ),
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

  protected readonly canSeeHistory = computed(() => this.access.isAdmin() || this.isMe());

  constructor() {
    effect(() => {
      const id = this.id();
      if (this.canSeeHistory()) void this.loadHistory(id);
      else this.changes.set(null);
    });
  }

  private async loadHistory(id: string): Promise<void> {
    try {
      const list = await this.store.history(id);
      if (id === this.id()) this.changes.set(list);
    } catch {
      this.changes.set([]);
    }
  }

  protected toggleAdmin(admin: boolean): void {
    const p = this.person();
    if (!p) return;
    // En espacios sin marcas previas, la cuenta original conserva su acceso al marcar a otra persona.
    const current = this.store.employees.items().filter((e) => this.access.roleOf(e) === 'admin');
    for (const e of current) if (!e.admin) this.store.employees.update(e.id, { admin: true });
    if (!admin && current.length <= 1) {
      this.toast.show('Debe quedar al menos un administrador.', 'danger');
      return;
    }
    this.store.logChanges(p, { admin });
    this.store.employees.update(p.id, { admin });
    void this.reloadHistorySoon();
    this.toast.show(admin ? `${p.firstName} ahora es administrador` : `${p.firstName} ya no es administrador`, 'info');
  }

  protected async invite(): Promise<void> {
    this.inviting.set(true);
    try {
      const { token, emailed } = await this.store.invite(this.id());
      this.inviteEmailed.set(!!emailed);
      const url = `${location.origin}/invitacion/${token}`;
      this.inviteUrl.set(url);
      await navigator.clipboard?.writeText(url).catch(() => undefined);
    } catch {
      this.toast.show('No se pudo crear la invitación. Revisa tu conexión.', 'danger');
    } finally {
      this.inviting.set(false);
    }
  }

  protected save(draft: Partial<PersonDraft>): void {
    const before = this.person();
    if (before) this.store.logChanges(before, draft);
    this.store.employees.update(this.id(), draft);
    this.toast.show('Perfil actualizado');
    void this.reloadHistorySoon();
  }

  /** Con servidor, el historial se registra allá: se relee tras guardar. */
  private async reloadHistorySoon(): Promise<void> {
    if (!this.canSeeHistory()) return;
    await new Promise((r) => setTimeout(r, 900));
    await this.loadHistory(this.id());
  }

  protected saveLook(look: PawnLook): void {
    this.store.employees.update(this.id(), { look });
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
