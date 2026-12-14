import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TenantService } from './core/tenant/tenant.service';
import { ServerStatus } from './core/config/server-status';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    @if (server.waking()) {
      <div class="waking" role="status" aria-live="polite">
        <span class="pulse" aria-hidden="true"></span>
        <span><b>Despertando el servidor…</b> La primera conexión del día tarda hasta un minuto. Tus cambios se guardan mientras tanto.</span>
      </div>
    }
  `,
  styles: `
    .waking {
      position: fixed;
      left: 50%;
      bottom: 20px;
      z-index: 1000;
      transform: translateX(-50%);
      display: flex;
      gap: 12px;
      align-items: center;
      width: min(560px, calc(100vw - 24px));
      padding: 12px 16px;
      border: 1px solid var(--border);
      border-radius: 14px;
      font-size: 14px;
      line-height: 1.4;
      color: var(--text);
      background: var(--surface-strong);
      box-shadow: var(--shadow);
      animation: rise 0.3s ease;
    }
    .pulse {
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--warning);
      animation: pulse 1.2s ease-in-out infinite;
    }
    @keyframes pulse {
      50% {
        opacity: 0.35;
        transform: scale(0.7);
      }
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translate(-50%, 12px);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  // Inyectarlo aquí garantiza que el tema se aplique desde el primer render.
  protected readonly tenant = inject(TenantService);
  protected readonly server = inject(ServerStatus);
}
