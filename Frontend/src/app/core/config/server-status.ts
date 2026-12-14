import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { AppConfigService } from './app-config';

/** Tras este tiempo sin respuesta se asume que el servidor está despertando. */
const SLOW_MS = 4000;

/**
 * Estado del API. En el plan gratuito, el servidor se duerme tras un rato sin
 * uso y la primera petición tarda ~50 s: aquí se detecta para avisar con
 * claridad en lugar de dejar la pantalla quieta.
 */
@Injectable({ providedIn: 'root' })
export class ServerStatus {
  private readonly slow = signal(0);
  readonly waking = computed(() => this.slow() > 0);

  track(): () => void {
    let counted = false;
    const timer = setTimeout(() => {
      counted = true;
      this.slow.update((n) => n + 1);
    }, SLOW_MS);
    return () => {
      clearTimeout(timer);
      if (counted) this.slow.update((n) => Math.max(0, n - 1));
    };
  }
}

/** Mide las peticiones al API propio (no a otros servicios). */
export const serverStatusInterceptor: HttpInterceptorFn = (req, next) => {
  const api = inject(AppConfigService).apiUrl;
  if (!api || !req.url.startsWith(api)) return next(req);
  const done = inject(ServerStatus).track();
  return next(req).pipe(finalize(done));
};
