import { Spotlight } from '../../shared/ui/spotlight';
import { celebrate } from '../../shared/motion/motion';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { Kudos, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

export const REACTIONS = ['🎉', '❤️', '👏', '🙌', '🔥'];

@Component({
  selector: 'hr-recognition',
  imports: [Spotlight, RouterLink, Icon, Avatar, EmptyState, RelativeTimePipe],
  templateUrl: './recognition.html',
  styleUrl: './recognition.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Recognition {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly nuevo = input<string>();

  protected readonly terms = this.tenant.terms;
  protected readonly reactions = REACTIONS;
  protected readonly fullName = fullName;
  protected readonly valueFilter = signal<string | null>(null);
  protected readonly selectedValue = signal<string>('');
  protected readonly message = signal('');
  protected readonly burst = signal<string | null>(null);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly values = computed(() => this.tenant.current()?.values ?? []);

  protected readonly feed = computed(() => {
    const v = this.valueFilter();
    return this.store.kudos
      .items()
      .filter((k) => !v || k.value === v)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  protected readonly leaderboard = computed(() => {
    const counts = new Map<string, number>();
    for (const k of this.store.kudos.items()) counts.set(k.toId, (counts.get(k.toId) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({ id, count, name: this.store.nameOf(id) }));
  });

  constructor() {
    effect(() => {
      if (this.nuevo()) queueMicrotask(() => this.openForm());
    });
  }

  protected openForm(): void {
    this.selectedValue.set(this.values()[0] ?? '');
    this.message.set('');
    this.dialog().nativeElement.showModal();
  }

  protected send(form: HTMLFormElement): void {
    const data = new FormData(form);
    const toId = String(data.get('toId') ?? '');
    // Los reconocimientos van a nombre propio (un administrador puede registrar los de otros).
    const fromId = this.access.isAdmin() ? String(data.get('fromId') ?? '') : (this.access.me()?.id ?? '');
    if (!toId || !this.message().trim()) return;
    if (toId === fromId) {
      this.toast.show('Reconoce a alguien más 😉', 'info');
      return;
    }
    const k = this.store.kudos.add({
      fromId,
      toId,
      value: this.selectedValue(),
      message: this.message().trim(),
      createdAt: new Date().toISOString(),
      reactions: {},
    });
    this.dialog().nativeElement.close();
    this.burst.set(k.id);
    setTimeout(() => this.burst.set(null), 1400);
    this.toast.show(`¡Enviado! ${this.store.nameOf(toId)} lo verá en su perfil.`);
    celebrate();
    this.router.navigate([], { queryParams: {} });
  }

  protected react(k: Kudos, emoji: string): void {
    this.store.kudos.update(k.id, { reactions: { ...k.reactions, [emoji]: (k.reactions[emoji] ?? 0) + 1 } });
  }

  protected reactionList(k: Kudos): [string, number][] {
    return Object.entries(k.reactions).filter(([, n]) => n > 0);
  }
}
