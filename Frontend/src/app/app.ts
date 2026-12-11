import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TenantService } from './core/tenant/tenant.service';
import { Icon } from './shared/ui/icon';
import { ToastService } from './shared/ui/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Icon],
  template: `
    <router-outlet />

    <div class="toasts" role="status" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="toast" [class]="t.tone">
          <hr-icon [name]="t.tone === 'danger' ? 'x' : t.tone === 'info' ? 'sparkles' : 'check'" [size]="16" />
          <span>{{ t.message }}</span>
          @if (t.action) {
            <button type="button" (click)="t.action.run(); toast.dismiss(t.id)">{{ t.action.label }}</button>
          }
        </div>
      }
    </div>
  `,
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly toast = inject(ToastService);
  // Inyectarlo aquí garantiza que el tema se aplique desde el primer render.
  protected readonly tenant = inject(TenantService);
}
