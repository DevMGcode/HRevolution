import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';
import { prefersReducedMotion } from '../../shared/motion/motion';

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
  /** El enlace de recuperar contraseña solo aparece si el servidor puede enviar correos. */
  protected readonly canEmail = this.auth.canEmail;
  private readonly tenant = inject(TenantService);
  private readonly router = inject(Router);
  /** Al llegar desde una invitación se vuelve a ella después de entrar. */
  private readonly returnTo = (() => {
    const url = inject(ActivatedRoute).snapshot.queryParamMap.get('volver') ?? '';
    return url.startsWith('/invitacion/') ? url : null;
  })();
  protected readonly config = inject(AppConfigService);

  protected readonly mode = signal<'login' | 'register'>('login');
  /** Vista "¿Olvidaste tu contraseña?" y si ya se envió el enlace. */
  protected readonly forgot = signal(false);
  protected readonly resetSent = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly remote = this.auth.remote;

  protected readonly form = this.fb.nonNullable.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    acceptPrivacy: [false],
  });

  /** Frases que rotan en el panel artístico. */
  protected readonly quotes = [
    'Las empresas que cuidan a su gente no necesitan convencer a nadie de quedarse.',
    'La cultura no se escribe en la pared: se vive en cada reconocimiento.',
    'Un buen equipo no se encuentra, se construye todos los días.',
  ];
  protected readonly quote = signal(0);

  /** Momentos del equipo que pasan en el feed vivo del póster. */
  protected readonly moments = [
    { who: '+1 kudo para Laura', text: 'por "Equipo primero"', icon: 'heart', color: 'oklch(0.64 0.22 355)' },
    { who: 'Vacaciones aprobadas', text: 'Andrés · 5 días en la playa', icon: 'island', color: 'oklch(0.7 0.15 190)' },
    { who: 'Nivel 4 desbloqueado', text: 'Lucía ahora es Impulsora', icon: 'trophy', color: 'oklch(0.75 0.16 70)' },
    { who: '¡Feliz cumpleaños!', text: 'Mateo cumple hoy 🎉', icon: 'cake', color: 'oklch(0.66 0.2 25)' },
    { who: 'Bienvenida, Isabella', text: 'se une a Producto', icon: 'rocket', color: 'oklch(0.6 0.22 285)' },
    { who: 'OKR completado', text: 'Ventas superó la meta 112 %', icon: 'target', color: 'oklch(0.68 0.17 150)' },
  ];

  protected readonly password = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  /** Fuerza estimada de la contraseña nueva (solo como guía visual). */
  protected readonly strength = computed(() => {
    const p = this.password();
    let score = 0;
    if (p.length >= 8) score++;
    if (p.length >= 12) score++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++;
    const labels = ['Muy débil', 'Débil', 'Aceptable', 'Fuerte', 'Muy fuerte'];
    return { level: score, label: labels[score] };
  });

  constructor() {
    void this.auth.checkEmail();
    const invited = inject(ActivatedRoute).snapshot.queryParamMap.get('correo');
    if (invited && this.returnTo) {
      this.form.controls.email.setValue(invited);
      this.setMode('register');
    }
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (prefersReducedMotion()) return;
      const id = setInterval(() => this.quote.update((i) => (i + 1) % this.quotes.length), 5200);
      destroy.onDestroy(() => clearInterval(id));
    });
  }

  protected setMode(mode: 'login' | 'register'): void {
    this.mode.set(mode);
    this.error.set(null);
    const name = this.form.controls.name;
    name.setValidators(mode === 'register' ? [Validators.required, Validators.minLength(2)] : []);
    name.updateValueAndValidity();
    // Ley 1581: para crear la cuenta hay que autorizar el tratamiento de datos.
    const accept = this.form.controls.acceptPrivacy;
    accept.setValidators(mode === 'register' ? [Validators.requiredTrue] : []);
    accept.updateValueAndValidity();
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
      if (this.mode() === 'register') await this.registerOrRecover(name.trim(), email.trim(), password);
      else await this.auth.login(email.trim(), password);
      // Con la cuenta se entra a un espacio real; la demo queda aparte.
      if (this.returnTo) this.router.navigateByUrl(this.returnTo);
      else this.router.navigateByUrl(this.tenant.openAccountSpace(email) ? '/app' : '/crear');
    } catch (err) {
      this.error.set(this.describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected showForgot(show: boolean): void {
    this.forgot.set(show);
    this.resetSent.set(false);
    this.error.set(null);
  }

  protected async sendReset(): Promise<void> {
    const email = this.form.controls.email;
    if (email.invalid) {
      email.markAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.auth.requestPasswordReset(email.value.trim());
      this.resetSent.set(true);
    } catch (err) {
      this.error.set(this.describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Si el servidor estaba despertando, la cuenta puede haberse creado aunque la
   * respuesta se perdiera; al reintentar llega «ya existe». En ese caso se
   * intenta entrar con los mismos datos antes de mostrar el error.
   */
  private async registerOrRecover(name: string, email: string, password: string): Promise<void> {
    try {
      await this.auth.register(name, email, password);
    } catch (err) {
      if (!(err instanceof HttpErrorResponse) || err.status !== 400) throw err;
      try {
        await this.auth.login(email, password);
      } catch {
        throw err;
      }
    }
  }

  /** Traduce la respuesta del API a un mensaje claro para la persona. */
  private describeError(err: unknown): string {
    if (!(err instanceof HttpErrorResponse) || err.status === 0) {
      return 'No pudimos conectar con el servidor. Intenta de nuevo en unos segundos.';
    }
    if (err.status === 429) return 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.';
    if (err.status === 401) return 'Correo o contraseña incorrectos.';
    if (err.status === 400) {
      // DRF devuelve {campo: ["mensaje"]} o {detail: "mensaje"}: se muestra el primero.
      const body = err.error as Record<string, unknown> | null;
      const first = body && Object.values(body).flat()[0];
      if (typeof first === 'string' && first.trim()) return first;
      return this.mode() === 'register' ? 'Revisa los datos e inténtalo de nuevo.' : 'Correo o contraseña incorrectos.';
    }
    return 'El servidor tuvo un problema. Intenta de nuevo en unos segundos.';
  }
}
