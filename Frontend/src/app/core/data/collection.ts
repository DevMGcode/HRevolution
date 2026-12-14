import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Signal, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { storage, uid } from '../storage';
import { Entity } from './models';

export interface SyncContext {
  http: HttpClient;
  apiUrl: () => string;
  tenantSlug: () => string | null;
  token: () => string | null;
  /** El servidor rechazó un cambio (p. ej. por permisos): se avisa y se restaura su versión. */
  onRejected?: (message: string) => void;
}

/**
 * Colección reactiva con estrategia offline-first:
 *  1. Lee y escribe al instante en almacenamiento local (por organización).
 *  2. Si hay un API configurado, sincroniza en segundo plano y la respuesta
 *     del servidor prevalece al recargar.
 * Los IDs se generan en el cliente (UUID) para que la UI sea optimista.
 */
export class Collection<T extends Entity> {
  private readonly state = signal<T[]>([]);
  private tenantId: string | null = null;
  /** Aumenta con cada cambio local: una respuesta vieja del servidor nunca pisa datos más nuevos. */
  private version = 0;

  readonly items: Signal<T[]> = this.state.asReadonly();
  readonly count = computed(() => this.state().length);

  constructor(
    readonly resource: string,
    private readonly sync: SyncContext,
  ) {}

  get loadedFor(): string | null {
    return this.tenantId;
  }

  load(tenantId: string | null): void {
    this.tenantId = tenantId;
    this.state.set(tenantId ? storage.get<T[]>(this.key(tenantId), []) : []);
    this.pull();
  }

  replaceAll(items: T[]): void {
    this.version++;
    this.state.set(items);
    this.persist();
  }

  /** Envía al servidor, en orden, todos los elementos locales (p. ej. datos de ejemplo). */
  /**
   * Sube todos los registros en orden. Un registro rechazado no detiene a
   * los demás; devuelve cuántos fallaron.
   */
  async pushAll(): Promise<number> {
    const headers = this.headers();
    if (!headers) return 0;
    let failed = 0;
    for (const item of this.state()) {
      try {
        await firstValueFrom(this.sync.http.post(`${this.sync.apiUrl()}/${this.resource}/`, item, { headers }));
      } catch (err) {
        failed++;
        console.warn(`[HRevolution] No se pudo sincronizar ${this.resource}/${item.id}`, err);
      }
    }
    return failed;
  }

  byId(id: string | null | undefined): T | undefined {
    return id ? this.state().find((i) => i.id === id) : undefined;
  }

  add(data: Omit<T, 'id'> & Partial<Entity>): T {
    const item = { ...data, id: data.id ?? uid() } as T;
    this.version++;
    this.state.update((list) => [item, ...list]);
    this.persist();
    this.request('POST', `${this.resource}/`, item);
    return item;
  }

  update(id: string, patch: Partial<T>): void {
    this.version++;
    this.state.update((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    this.persist();
    this.request('PATCH', `${this.resource}/${id}/`, patch);
  }

  remove(id: string): void {
    this.version++;
    this.state.update((list) => list.filter((i) => i.id !== id));
    this.persist();
    this.request('DELETE', `${this.resource}/${id}/`);
  }

  private key(tenantId: string): string {
    return `hrv.data.${tenantId}.${this.resource}`;
  }

  private persist(): void {
    if (this.tenantId) storage.set(this.key(this.tenantId), this.state());
  }

  private headers(): HttpHeaders | null {
    const api = this.sync.apiUrl();
    const slug = this.sync.tenantSlug();
    if (!api || !slug) return null;
    let headers = new HttpHeaders({ 'X-Organization': slug });
    const token = this.sync.token();
    if (token) headers = headers.set('Authorization', `Token ${token}`);
    return headers;
  }

  /** Cambios propios que aún se están guardando en el servidor. */
  private saving = 0;

  /** Vuelve a pedir los datos al servidor (si hay uno conectado y nada propio se está guardando). */
  refresh(): void {
    if (this.saving === 0) this.pull();
  }

  private pull(): void {
    const headers = this.headers();
    if (!headers) return;
    const requestedFor = this.tenantId;
    const requestedAt = this.version;
    this.sync.http.get<T[] | { results: T[] }>(`${this.sync.apiUrl()}/${this.resource}/`, { headers }).subscribe({
      next: (res) => {
        if (requestedFor !== this.tenantId || requestedAt !== this.version) return;
        this.state.set(Array.isArray(res) ? res : res.results);
        this.persist();
      },
      error: () => {
        /* sin conexión con el API: seguimos con los datos locales */
      },
    });
  }

  private request(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): void {
    const headers = this.headers();
    if (!headers) return;
    this.saving++;
    const done = () => (this.saving = Math.max(0, this.saving - 1));
    this.sync.http.request(method, `${this.sync.apiUrl()}/${path}`, { body, headers }).subscribe({
      next: done,
      error: (err: { status?: number; error?: { detail?: string } }) => {
        done();
        console.warn(`[HRevolution] No se pudo sincronizar ${method} ${path}`, err);
        if (err.status === 403 || err.status === 400) {
          this.version++;
          this.pull();
          this.sync.onRejected?.(err.error?.detail ?? 'No se pudo guardar el cambio.');
        }
      },
    });
  }
}
