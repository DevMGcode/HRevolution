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
      this.http.post<AuthResponse>(`${this.config.apiUrl}/auth/register/`, { name, email, password }),
    );
    this.applySession(res);
  }

  /** Registra en el servidor la organización creada en el asistente. */
  async publishOrganization(org: TenantConfig): Promise<void> {
    const token = storage.get<string | null>(TOKEN_KEY, null);
    if (!this.remote() || !token) return;
    const headers = new HttpHeaders({ Authorization: `Token ${token}` });
    await firstValueFrom(this.http.post(`${this.config.apiUrl}/organizations/`, org, { headers }));
  }

  logout(): void {
    storage.remove(TOKEN_KEY);
    storage.remove(USER_KEY);
    this.user.set(null);
  }

  private applySession(res: AuthResponse): void {
    storage.set(TOKEN_KEY, res.token);
    this.setUser(res.user);
    for (const org of res.organizations ?? []) {
      if (!this.tenant.tenants().some((t) => t.slug === org.slug)) {
        this.tenant.tenants.update((list) => [...list, org]);
      }
    }
    if (res.organizations?.length) this.tenant.switchTo(res.organizations[0].id);
  }

  private setUser(user: SessionUser): void {
    storage.set(USER_KEY, user);
    this.user.set(user);
  }
}
