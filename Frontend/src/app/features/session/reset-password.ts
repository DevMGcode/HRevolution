import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';

/** Crear una contraseña nueva desde el enlace que llega por correo. */
@Component({
  selector: 'hr-reset-password',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <main class="page">
      <form class="card" (submit)="$event.preventDefault(); save()">
        <span class="logo" aria-hidden="true"><hr-icon name="lock" [size]="26" /></span>
        @if (!uid() || !token()) {
          <h1>Este enlace no está completo</h1>
          <p class="muted">Ábrelo de nuevo desde el correo o pide uno nuevo.</p>
          <a class="btn" routerLink="/session">Ir a iniciar sesión</a>
        } @else {
          <h1>Crea tu contraseña nueva</h1>
          <p class="muted">Usa al menos 8 caracteres. Al guardarla, se cierran las sesiones abiertas en otros dispositivos.</p>
          <label class="field">
            <span>Contraseña nueva</span>
            <input class="input" [type]="show() ? 'text' : 'password'" name="password" [(ngModel)]="password" autocomplete="new-password" minlength="8" required />
          </label>
          <label class="field">
            <span>Repítela</span>
            <input class="input" [type]="show() ? 'text' : 'password'" name="confirm" [(ngModel)]="confirm" autocomplete="new-password" required />
          </label>
          <label class="show"><input type="checkbox" [checked]="show()" (change)="show.set(!show())" /> Mostrar contraseña</label>
          @if (error()) {
            <p class="alert" role="alert">{{ error() }}</p>
          }
          <button type="submit" class="btn primary lg" [disabled]="saving()">{{ saving() ? 'Guardando…' : 'Guardar y entrar' }}</button>
          @if (expired()) {
            <a class="btn ghost" routerLink="/session">Pedir un enlace nuevo</a>
          }
        }
      </form>
    </main>
  `,
  styles: `
    .page {
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      background:
        radial-gradient(60% 50% at 20% 10%, color-mix(in srgb, var(--brand) 22%, transparent), transparent),
        var(--bg);
    }
    .card {
      width: min(420px, 100%);
      display: grid;
      gap: 14px;
      padding: 32px 28px;
    }
    .logo {
      justify-self: center;
      display: grid;
      place-items: center;
      width: 54px;
      height: 54px;
      border-radius: 16px;
      color: #fff;
      background: var(--brand);
    }
    h1 {
      margin: 0;
      text-align: center;
      font-family: var(--font-display);
      font-size: 24px;
    }
    .muted {
      margin: 0;
      text-align: center;
      line-height: 1.5;
    }
    .show {
      display: flex;
      gap: 8px;
      align-items: center;
      font-size: 13px;
      color: var(--text-muted);
    }
    .alert {
      margin: 0;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 14px;
      color: var(--danger);
      background: color-mix(in srgb, var(--danger) 10%, transparent);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPassword {
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantService);
  private readonly router = inject(Router);

  /** Llegan en la URL del correo: /restablecer?uid=…&token=… */
  readonly uid = input('');
  readonly token = input('');

  protected password = '';
  protected confirm = '';
  protected readonly show = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly expired = signal(false);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.password.length < 8) return this.error.set('La contraseña debe tener al menos 8 caracteres.');
    if (this.password !== this.confirm) return this.error.set('Las dos contraseñas no coinciden.');
    this.saving.set(true);
    try {
      await this.auth.resetPassword(this.uid(), this.token(), this.password);
      const email = this.auth.user()?.email ?? '';
      void this.router.navigateByUrl(this.tenant.openAccountSpace(email) ? '/app' : '/crear');
    } catch (err) {
      const body = err instanceof HttpErrorResponse ? (err.error as Record<string, unknown> | null) : null;
      if (body?.['password']) {
        this.error.set(String((body['password'] as string[])[0]));
      } else if (err instanceof HttpErrorResponse && err.status === 400) {
        this.expired.set(true);
        this.error.set('El enlace venció o ya se usó. Pide uno nuevo desde "¿Olvidaste tu contraseña?".');
      } else {
        this.error.set('No pudimos conectar con el servidor. Intenta de nuevo en unos segundos.');
      }
    } finally {
      this.saving.set(false);
    }
  }
}
