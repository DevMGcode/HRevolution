import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';

/**
 * Página 404. Conserva la identidad de la versión original del equipo
 * (degradado violeta → rojo, título "Error 404" con emojis) con un
 * tratamiento visual actualizado y una salida clara para el usuario.
 */
@Component({
  selector: 'hr-not-found',
  imports: [RouterLink, Icon],
  template: `
    <section class="error-container">
      <div class="glow" aria-hidden="true"></div>
      <p class="code" aria-hidden="true">404</p>
      <h1 class="error-title">🏷️ Error 404 🖥️</h1>
      <p class="error-message">Página no encontrada <span class="emoji">&#9888;</span></p>
      <p class="hint">Puede que el enlace esté roto o que el módulo no esté activo para tu empresa.</p>
      <div class="actions">
        <a class="btn lg light" [routerLink]="tenant.hasWorkspace() ? '/app' : '/'">
          <hr-icon name="home" [size]="18" /> Volver al inicio
        </a>
      </div>
    </section>
  `,
  styles: `
    .error-container {
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 100dvh;
      padding: 24px;
      text-align: center;
      color: #fff;
      background: linear-gradient(to bottom, #8e44ad, #c0392b);
    }
    .glow {
      position: absolute;
      width: 60vmax;
      height: 60vmax;
      border-radius: 50%;
      background: radial-gradient(circle, rgb(255 255 255 / 0.18), transparent 60%);
      animation: drift 8s ease-in-out infinite alternate;
    }
    @keyframes drift {
      to {
        transform: translate(10%, -8%);
      }
    }
    .code {
      position: relative;
      font-family: var(--font-display);
      font-size: clamp(120px, 26vw, 260px);
      font-weight: 800;
      line-height: 0.9;
      color: transparent;
      -webkit-text-stroke: 2px rgb(255 255 255 / 0.5);
    }
    .error-title {
      position: relative;
      font-size: clamp(32px, 5vw, 48px);
    }
    .error-message {
      position: relative;
      font-size: 1.5em;
    }
    .emoji {
      font-size: 1.2em;
      margin-left: 5px;
    }
    .hint {
      position: relative;
      max-width: 44ch;
      opacity: 0.85;
    }
    .actions {
      position: relative;
      margin-top: 18px;
    }
    .btn.light {
      --btn-bg: #fff;
      --btn-fg: #49139f;
      --btn-border: transparent;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFound {
  protected readonly tenant = inject(TenantService);
}
