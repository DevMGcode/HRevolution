import { MatSliderModule } from '@angular/material/slider';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { Objective, ObjectiveScope, fullName } from '../../core/data/models';
import { uid } from '../../core/storage';
import { TenantService } from '../../core/tenant/tenant.service';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

const SCOPES: { id: ObjectiveScope; label: string; icon: string }[] = [
  { id: 'company', label: 'Empresa', icon: 'building' },
  { id: 'team', label: 'Equipo', icon: 'users' },
  { id: 'individual', label: 'Individual', icon: 'target' },
];

@Component({
  selector: 'hr-performance',
  imports: [MatSliderModule, RouterLink, Icon, Avatar, EmptyState],
  templateUrl: './performance.html',
  styleUrl: './performance.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Performance {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);

  protected readonly scopes = SCOPES;
  protected readonly fullName = fullName;
  protected readonly scope = signal<ObjectiveScope | 'all'>('all');
  protected readonly krDrafts = signal<string[]>(['', '']);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly objectives = computed(() => {
    const s = this.scope();
    const order: ObjectiveScope[] = ['company', 'team', 'individual'];
    return this.store.objectives
      .items()
      .filter((o) => s === 'all' || o.scope === s)
      .sort((a, b) => order.indexOf(a.scope) - order.indexOf(b.scope));
  });

  protected readonly overall = computed(() => {
    const all = this.store.objectives.items().flatMap((o) => o.keyResults);
    return all.length ? Math.round(all.reduce((s, k) => s + k.progress, 0) / all.length) : 0;
  });

  protected progress(o: Objective): number {
    return Math.round(o.keyResults.reduce((s, k) => s + k.progress, 0) / Math.max(1, o.keyResults.length));
  }

  protected health(p: number): { label: string; tone: string } {
    if (p >= 70) return { label: 'En curso', tone: 'success' };
    if (p >= 40) return { label: 'Atención', tone: 'warning' };
    return { label: 'En riesgo', tone: 'danger' };
  }

  protected scopeLabel(s: ObjectiveScope): string {
    return SCOPES.find((x) => x.id === s)!.label;
  }

  protected setProgress(o: Objective, krId: string, value: number): void {
    if (!this.access.canManageGoalsOf(o.ownerId)) return;
    this.store.objectives.update(o.id, {
      keyResults: o.keyResults.map((k) => (k.id === krId ? { ...k, progress: value } : k)),
    });
  }

  protected openForm(): void {
    this.krDrafts.set(['', '']);
    this.dialog().nativeElement.showModal();
  }

  protected updateKr(i: number, value: string): void {
    this.krDrafts.update((list) => list.map((v, j) => (j === i ? value : v)));
  }

  protected create(form: HTMLFormElement): void {
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    const krs = this.krDrafts().map((k) => k.trim()).filter(Boolean);
    if (!title || !krs.length) {
      this.toast.show('Escribe el objetivo y al menos un resultado clave.', 'danger');
      return;
    }
    const now = new Date();
    this.store.objectives.add({
      title,
      ownerId: String(data.get('ownerId')),
      scope: data.get('scope') as ObjectiveScope,
      quarter: `T${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`,
      keyResults: krs.map((t) => ({ id: uid(), title: t, progress: 0 })),
    });
    form.reset();
    this.dialog().nativeElement.close();
    this.toast.show('Objetivo creado. ¡A por ello! 🚀');
  }

  protected remove(o: Objective): void {
    this.store.objectives.remove(o.id);
    this.toast.show('Objetivo eliminado', 'info', { label: 'Deshacer', run: () => this.store.objectives.add(o) });
  }
}
