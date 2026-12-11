import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/**
 * Configuración en tiempo de ejecución (public/app-config.json).
 * Permite desplegar el mismo build para distintas empresas o entornos
 * sin recompilar: basta con cambiar el JSON servido junto a la app.
 */
export interface AppConfig {
  /** URL base del API de Django, p. ej. "http://localhost:8000/api". Vacío = modo local. */
  apiUrl: string;
  /** Nombre de la plataforma mostrado en la landing (marca blanca para revendedores). */
  platformName: string;
  /** Permite que cualquier visitante cree un espacio de trabajo nuevo. */
  allowSignup: boolean;
}

const DEFAULT_CONFIG: AppConfig = {
  apiUrl: '',
  platformName: 'HRevolution',
  allowSignup: true,
};

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private readonly http = inject(HttpClient);
  readonly config = signal<AppConfig>(DEFAULT_CONFIG);

  async load(): Promise<void> {
    try {
      const remote = await firstValueFrom(this.http.get<Partial<AppConfig>>('app-config.json'));
      this.config.set({ ...DEFAULT_CONFIG, ...remote });
    } catch {
      this.config.set(DEFAULT_CONFIG);
    }
  }

  get apiUrl(): string {
    return this.config().apiUrl.replace(/\/$/, '');
  }
}
