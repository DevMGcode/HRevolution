import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Badge, Insights } from '../../core/data/insights';
import { HrStore } from '../../core/data/hr-store';
import { storage } from '../../core/storage';
import { TenantService } from '../../core/tenant/tenant.service';
import { celebrate, haptic } from '../../shared/motion/motion';
import { Avatar } from '../../shared/ui/avatar';
import { CountUp } from '../../shared/ui/count-up';

/**
 * Logros: nivel, insignias y misión del equipo, calculados con lo que cada
 * persona ya hace en la plataforma (kudos, formación, documentos, metas y
 * antigüedad). Las insignias nuevas se revelan con una animación 3D.
 */
@Component({
  selector: 'hr-achievements',
  imports: [RouterLink, Avatar, CountUp],
  templateUrl: './achievements.html',
  styleUrl: './achievements.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Achievements {
  private readonly insights = inject(Insights);
  private readonly store = inject(HrStore);
  private readonly tenant = inject(TenantService);

  protected readonly me = this.store.me;
  protected readonly stats = computed(() => (this.me() ? this.insights.statsFor(this.me()!) : null));
  protected readonly badges = computed(() => (this.stats() ? this.insights.badgesFor(this.stats()!) : []));
  protected readonly level = computed(() => (this.stats() ? this.insights.levelFor(this.badges(), this.stats()!) : null));
  protected readonly mission = this.insights.mission;
  protected readonly ranking = computed(() => this.insights.ranking().slice(0, 5));
  protected readonly unlockedCount = computed(() => this.badges().filter((b) => b.unlocked).length);

  /** Insignia que se muestra en grande (revelación 3D). */
  protected readonly reveal = signal<{ badge: Badge; fresh: boolean } | null>(null);

  // <dialog> nativo: se abre en la capa superior, por encima del menú lateral.
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('revealDlg');

  private readonly seenKey = computed(() => `hrv.badges.${this.tenant.current()?.id}.${this.me()?.id}`);

  constructor() {
    // Revela automáticamente la primera insignia que la persona no había visto.
    queueMicrotask(() => {
      const seen = new Set(storage.get<string[]>(this.seenKey(), []));
      const fresh = this.badges().filter((b) => b.unlocked && !seen.has(b.id));
      storage.set(
        this.seenKey(),
        this.badges()
          .filter((b) => b.unlocked)
          .map((b) => b.id),
      );
      if (fresh.length) setTimeout(() => this.open(fresh[fresh.length - 1], true), 700);
    });
  }

  protected open(badge: Badge, fresh = false): void {
    haptic(badge.unlocked ? [10, 40, 20] : 8);
    this.reveal.set({ badge, fresh });
    const dlg = this.dialog().nativeElement;
    if (!dlg.open) dlg.showModal();
    if (badge.unlocked) setTimeout(() => celebrate(), fresh ? 900 : 450);
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected tilt(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -18}deg`);
    el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 22}deg`);
    el.style.setProperty('--gx', `${((e.clientX - r.left) / r.width) * 100}%`);
  }

  protected untilt(e: PointerEvent): void {
    const el = e.currentTarget as HTMLElement;
    el.style.removeProperty('--rx');
    el.style.removeProperty('--ry');
  }

  protected pct(v: number): number {
    return Math.round(v * 100);
  }
}
