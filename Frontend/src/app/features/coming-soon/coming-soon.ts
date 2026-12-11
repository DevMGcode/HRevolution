import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODULE_CATALOG } from '../../core/tenant/modules.catalog';
import { storage } from '../../core/storage';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

/** Página para módulos del roadmap: recoge interés para priorizar el desarrollo. */
@Component({
  selector: 'hr-coming-soon',
  imports: [RouterLink, Icon],
  template: `
    <div class="page">
      <section class="soon">
        <span class="icon"><hr-icon [name]="module()?.icon ?? 'sparkles'" [size]="34" /></span>
        <span class="badge info">En construcción</span>
        <h1>{{ module()?.name ?? 'Módulo' }}</h1>
        <p>{{ module()?.description }}</p>
        <p class="muted">Estamos construyendo este módulo. Cuéntanos que te interesa y lo priorizamos.</p>
        <div class="actions">
          <button type="button" class="btn primary" (click)="vote()">
            <hr-icon name="heart" [size]="16" /> {{ voted() ? 'Ya votaste' : 'Lo quiero' }}
          </button>
          <a class="btn" routerLink="/app">Volver al inicio</a>
        </div>
      </section>
    </div>
  `,
  styles: `
    .soon {
      display: grid;
      justify-items: center;
      text-align: center;
      gap: 12px;
      max-width: 560px;
      margin: 8vh auto 0;
      h1 {
        font-size: 40px;
      }
      p {
        font-size: 17px;
      }
    }
    .icon {
      width: 84px;
      height: 84px;
      border-radius: 28px;
      display: grid;
      place-items: center;
      color: var(--brand-ink);
      background: linear-gradient(135deg, var(--brand), var(--accent));
      box-shadow: 0 20px 40px -16px var(--brand-glow);
      animation: bob 3s ease-in-out infinite;
    }
    @keyframes bob {
      50% {
        transform: translateY(-8px);
      }
    }
    .actions {
      display: flex;
      gap: 10px;
      margin-top: 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComingSoon {
  private readonly toast = inject(ToastService);
  readonly id = input.required<string>();
  protected readonly module = computed(() => MODULE_CATALOG.find((m) => m.id === this.id()));
  protected readonly voted = computed(() => storage.get<string[]>('hrv.votes', []).includes(this.id()));

  protected vote(): void {
    const votes = storage.get<string[]>('hrv.votes', []);
    if (!votes.includes(this.id())) storage.set('hrv.votes', [...votes, this.id()]);
    this.toast.show('¡Gracias! Tu voto nos ayuda a priorizar.');
  }
}
