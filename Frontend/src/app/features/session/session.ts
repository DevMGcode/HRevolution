import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';

/**
 * Inicio de sesión y registro. Evoluciona el componente `session` original
 * (Nombre, Correo electrónico, Contraseña sobre la paleta Electric Violet)
 * con validación, estados de carga, mostrar/ocultar contraseña y conexión
 * real al API cuando está configurado.
 */
@Component({
  selector: 'hr-session',
  imports: [ReactiveFormsModule, RouterLink, Icon],
  templateUrl: './session.html',
  styleUrl: './session.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Session {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantService);
  private readonly router = inject(Router);
  protected readonly config = inject(AppConfigService);

  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly remote = this.auth.remote;

  protected readonly form = this.fb.nonNullable.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected setMode(mode: 'login' | 'register'): void {
    this.mode.set(mode);
    this.error.set(null);
    const name = this.form.controls.name;
    name.setValidators(mode === 'register' ? [Validators.required, Validators.minLength(2)] : []);
    name.updateValueAndValidity();
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set(null);
    try {
      if (this.mode() === 'register') await this.auth.register(name.trim(), email.trim(), password);
      else await this.auth.login(email.trim(), password);
      this.router.navigateByUrl(this.tenant.hasWorkspace() ? '/app' : '/crear');
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0;
      this.error.set(
        status === 400 || status === 401
          ? 'Correo o contraseña incorrectos.'
          : 'No pudimos conectar con el servidor. Intenta de nuevo en unos segundos.',
      );
    } finally {
      this.loading.set(false);
    }
  }
}
