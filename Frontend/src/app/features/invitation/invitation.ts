import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, InvitationInfo } from '../../core/auth/auth.service';
import { Icon } from '../../shared/ui/icon';

type State = 'loading' | 'ready' | 'invalid' | 'expired' | 'joining' | 'error';

/**
 * Invitación a una organización. Quien la recibe entra (o crea su cuenta)
 * con el mismo correo con el que aparece en el directorio, y al aceptar su
 * cuenta queda conectada con su perfil: "Mi perfil", sus ausencias, su rol.
 */
@Component({
  selector: 'hr-invitation',
  imports: [RouterLink, Icon],
  template: `
    <main class="invite">
      <section class="card">
        <span class="logo" aria-hidden="true"><hr-icon name="handshake" [size]="28" /></span>
        @switch (state()) {
          @case ('loading') {
            <h1>Revisando tu invitación…</h1>
          }
          @case ('invalid') {
            <h1>Esta invitación no existe</h1>
            <p class="muted">Revisa que el enlace esté completo o pide uno nuevo a quien te invitó.</p>
            <a class="btn" routerLink="/">Ir al inicio</a>
          }
          @case ('expired') {
            <h1>La invitación venció</h1>
            <p class="muted">Las invitaciones duran 14 días. Pide a un administrador de {{ info()?.organization }} que te envíe una nueva.</p>
          }
          @default {
            @if (info(); as i) {
              <p class="eyebrow">Te invitaron a</p>
              <h1>{{ i.organization }}</h1>
              <p class="muted">Hola, {{ i.person }}. Al aceptar, tu cuenta queda conectada con tu perfil: podrás ver y editar tus datos, pedir ausencias y participar con tu equipo.</p>

              @if (!auth.isLoggedIn()) {
                <p class="note"><hr-icon name="mail" [size]="16" /> Entra o crea tu cuenta con <b>{{ i.email }}</b>.</p>
                <a class="btn primary lg" routerLink="/session" [queryParams]="{ volver: returnUrl(), correo: i.email }">Continuar</a>
              } @else if (!sameEmail()) {
                <p class="note warn">
                  Entraste como <b>{{ auth.user()?.email }}</b>, pero la invitación es para <b>{{ i.email }}</b>.
                </p>
                <button type="button" class="btn lg" (click)="switchAccount()">Entrar con otra cuenta</button>
              } @else {
                @if (error()) {
                  <p class="note warn" role="alert">{{ error() }}</p>
                }
                <button type="button" class="btn primary lg" (click)="accept()" [disabled]="state() === 'joining'">
                  <hr-icon name="check" [size]="18" /> {{ i.accepted ? 'Entrar a ' + i.organization : 'Aceptar invitación' }}
                </button>
              }
            }
          }
        }
      </section>
    </main>
  `,
  styles: `
    .invite {
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      background:
        radial-gradient(60% 50% at 20% 10%, color-mix(in srgb, var(--brand) 22%, transparent), transparent),
        var(--bg);
    }
    .card {
      width: min(460px, 100%);
      display: grid;
      gap: 14px;
      justify-items: center;
      text-align: center;
      padding: 36px 28px;
    }
    .logo {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border-radius: 16px;
      color: #fff;
      background: var(--brand);
    }
    h1 {
      margin: 0;
      font-family: var(--font-display);
      font-size: 26px;
    }
    .eyebrow {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      color: var(--brand);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .muted {
      margin: 0;
      line-height: 1.5;
    }
    .note {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 14px;
      background: var(--surface-2, color-mix(in srgb, var(--brand) 8%, transparent));
    }
    .note.warn {
      color: var(--danger);
      background: color-mix(in srgb, var(--danger) 10%, transparent);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Invitation {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly token = input.required<string>();

  protected readonly state = signal<State>('loading');
  protected readonly info = signal<InvitationInfo | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly returnUrl = computed(() => `/invitacion/${this.token()}`);
  protected readonly sameEmail = computed(
    () => this.auth.user()?.email.toLowerCase() === this.info()?.email.toLowerCase(),
  );

  constructor() {
    effect(() => {
      const token = this.token();
      this.auth
        .getInvitation(token)
        .then((info) => {
          this.info.set(info);
          this.state.set(info.expired && !info.accepted ? 'expired' : 'ready');
        })
        .catch(() => this.state.set('invalid'));
    });
  }

  protected async accept(): Promise<void> {
    const info = this.info();
    if (!info) return;
    this.state.set('joining');
    this.error.set(null);
    try {
      await this.auth.acceptInvitation(this.token(), info.organization);
      void this.router.navigateByUrl('/app');
    } catch (err) {
      this.state.set('ready');
      const detail = err instanceof HttpErrorResponse ? err.error?.detail : null;
      this.error.set(detail ?? 'No pudimos aceptar la invitación. Intenta de nuevo en un momento.');
    }
  }

  protected switchAccount(): void {
    this.auth.logout();
    void this.router.navigate(['/session'], { queryParams: { volver: this.returnUrl(), correo: this.info()?.email } });
  }
}
