import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../config/app-config';
import { storage } from '../storage';
import { TenantConfig } from '../tenant/tenant.model';
import { TenantService } from '../tenant/tenant.service';

const TOKEN_KEY = 'hrv.token';
const USER_KEY = 'hrv.user';

export interface SessionUser {
  name: string;
  email: string;
}

export interface InvitationInfo {
  organization: string;
  person: string;
  email: string;
  accepted: boolean;
  expired: boolean;
}

interface AuthResponse {
  token: string;
  user: SessionUser;
  organizations: TenantConfig[];
}

/**
 * Sesión del usuario. Con API configurado autentica contra Django
 * (token DRF); en modo local guarda el usuario en el navegador para
 * que la experiencia sea idéntica sin backend.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly tenant = inject(TenantService);

  readonly user = signal<SessionUser | null>(storage.get<SessionUser | null>(USER_KEY, null));
  readonly isLoggedIn = computed(() => this.user() !== null);
  readonly remote = computed(() => !!this.config.config().apiUrl);

  async login(email: string, password: string): Promise<void> {
    if (!this.remote()) {
      this.setUser({ name: this.user()?.name ?? email.split('@')[0], email });
      return;
    }
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${this.config.apiUrl}/auth/login/`, { email, password }),
    );
    this.applySession(res);
  }

  async register(name: string, email: string, password: string): Promise<void> {
    if (!this.remote()) {
      this.setUser({ name, email });
      return;
    }
    const res = await firstValueFrom(
      // La pantalla de registro solo deja continuar con la casilla de la política marcada.
      this.http.post<AuthResponse>(`${this.config.apiUrl}/auth/register/`, { name, email, password, acceptPrivacy: true }),
    );
    this.applySession(res);
  }

  /**
   * Si el servidor puede enviar correos. Mientras no haya un proveedor
   * configurado, la app no ofrece "¿Olvidaste tu contraseña?".
   */
  readonly canEmail = signal(false);
  private emailChecked = false;

  /** Pregunta una sola vez al servidor si puede enviar correos. */
  async checkEmail(): Promise<void> {
    if (this.emailChecked || !this.remote()) return;
    this.emailChecked = true;
    try {
      const res = await firstValueFrom(this.http.get<{ email?: boolean }>(`${this.config.apiUrl}/health/`));
      this.canEmail.set(res.email === true);
    } catch {
      this.emailChecked = false;
    }
  }

  /** Envía el enlace para crear una contraseña nueva (responde igual exista o no la cuenta). */
  async requestPasswordReset(email: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.config.apiUrl}/auth/password-reset/`, { email }));
  }

  /** Cambia la contraseña con el enlace del correo y abre la sesión. */
  async resetPassword(uid: string, token: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${this.config.apiUrl}/auth/password-reset/confirm/`, { uid, token, password }),
    );
    this.applySession(res);
  }

  /** Datos personales de la cuenta (derecho de acceso, Ley 1581). */
  exportMyData(): Promise<unknown> {
    return firstValueFrom(this.http.get(`${this.config.apiUrl}/auth/account/`, { headers: this.authHeaders() }));
  }

  /** Borra la cuenta (pide la contraseña) y cierra la sesión. */
  async deleteAccount(password: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.config.apiUrl}/auth/account/`, { headers: this.authHeaders(), body: { password } }),
    );
    this.logout();
  }

  private authHeaders(): HttpHeaders {
    return new HttpHeaders({ Authorization: `Token ${storage.get<string | null>(TOKEN_KEY, null)}` });
  }

  /** Registra en el servidor la organización creada en el asistente. */
  async publishOrganization(org: TenantConfig): Promise<void> {
    const token = storage.get<string | null>(TOKEN_KEY, null);
    if (!this.remote() || !token) return;
    const headers = new HttpHeaders({ Authorization: `Token ${token}` });
    await firstValueFrom(this.http.post(`${this.config.apiUrl}/organizations/`, org, { headers }));
  }

  /** Datos públicos de una invitación (a qué organización y para qué correo). */
  getInvitation(token: string): Promise<InvitationInfo> {
    return firstValueFrom(this.http.get<InvitationInfo>(`${this.config.apiUrl}/invitations/${encodeURIComponent(token)}/`));
  }

  /** Conecta la cuenta con su persona en la organización y abre ese espacio. */
  async acceptInvitation(token: string, organizationName: string): Promise<void> {
    const headers = new HttpHeaders({ Authorization: `Token ${storage.get<string | null>(TOKEN_KEY, null)}` });
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${this.config.apiUrl}/invitations/${encodeURIComponent(token)}/accept/`, {}, { headers }),
    );
    this.applySession(res);
    const joined = this.tenant.tenants().find((t) => !t.demo && t.name === organizationName);
    if (joined) this.tenant.switchTo(joined.id);
  }

  logout(): void {
    // Con API, los datos reales viven en el servidor: no se dejan en este
    // navegador para la siguiente persona que lo use.
    if (this.remote()) this.tenant.forgetOwnSpaces();
    storage.remove(TOKEN_KEY);
    storage.remove(USER_KEY);
    this.user.set(null);
    this.tenant.setAccount(null);
  }

  private applySession(res: AuthResponse): void {
    storage.set(TOKEN_KEY, res.token);
    this.setUser(res.user);
    this.tenant.syncOwnFromServer(res.organizations ?? []);
    const first = res.organizations?.[0];
    const local = first && this.tenant.tenants().find((t) => t.slug === first.slug);
    if (local) this.tenant.switchTo(local.id);
  }

  private setUser(user: SessionUser): void {
    storage.set(USER_KEY, user);
    this.user.set(user);
    this.tenant.setAccount(user.email);
  }
}
