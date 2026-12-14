import { Injectable, computed, inject, signal } from '@angular/core';
import { Access } from '../auth/access';
import { localIsoDate } from '../dates';
import { storage } from '../storage';
import { TenantService } from '../tenant/tenant.service';
import { HrStore } from './hr-store';
import { LeaveRequest } from './models';

export interface Notice {
  id: string;
  icon: string;
  tone: 'brand' | 'success' | 'warning' | 'danger';
  title: string;
  body?: string;
  /** Momento del aviso (ISO); ordena la lista y decide si es nuevo. */
  at: string;
  route: string;
  queryParams?: Record<string, string>;
}

/** Avisos de las últimas semanas; lo más viejo ya no es noticia. */
const WINDOW_DAYS = 21;

/**
 * Centro de avisos. No guarda mensajes: los deduce de los datos que la app
 * ya tiene (ausencias, reconocimientos) según el rol de quien la usa:
 *  - quien decide (líder o administrador): solicitudes pendientes de su equipo;
 *  - la persona: cuando aprueban o rechazan lo suyo, y cuando empieza su ausencia;
 *  - todos: los reconocimientos que reciben.
 * Lo único que se guarda (en este navegador) es hasta cuándo se leyó.
 */
@Injectable({ providedIn: 'root' })
export class Notifications {
  private readonly store = inject(HrStore);
  private readonly access = inject(Access);
  private readonly tenant = inject(TenantService);

  /** Cambia al marcar como leído para que el contador se recalcule. */
  private readonly seenTick = signal(0);

  private readonly seenKey = computed(() => {
    const t = this.tenant.current()?.id;
    const me = this.access.me()?.id;
    return t && me ? `hrv.seen.${t}.${me}` : null;
  });

  readonly seenAt = computed(() => {
    this.seenTick();
    const key = this.seenKey();
    return key ? storage.get<string>(key, '') : '';
  });

  readonly items = computed<Notice[]>(() => {
    const me = this.access.me();
    if (!me) return [];
    const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
    const today = localIsoDate();
    const tomorrow = localIsoDate(new Date(Date.now() + 86_400_000));
    // Medianoche local en ISO (UTC), comparable con las demás fechas de los avisos.
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const out: Notice[] = [];
    const policy = (l: LeaveRequest) =>
      this.tenant.current()?.leavePolicies.find((p) => p.id === l.policyId)?.name.toLowerCase() ?? 'una ausencia';
    const range = (l: LeaveRequest) => `${shortDate(l.from)}${l.to !== l.from ? ` al ${shortDate(l.to)}` : ''}`;

    for (const l of this.store.leaves.items()) {
      // Para quien decide: lo que espera su respuesta.
      if (this.access.canDecide(l) && !this.access.isMe(l.employeeId)) {
        out.push({
          id: `leave-pending-${l.id}`,
          icon: 'calendar',
          tone: 'warning',
          title: `${this.store.employees.byId(l.employeeId)?.firstName ?? 'Alguien'} pidió ${policy(l)}`,
          body: `${range(l)} · ${l.days} ${l.days === 1 ? 'día hábil' : 'días hábiles'}. Espera tu respuesta.`,
          at: l.createdAt,
          route: '/app/ausencias',
        });
      }
      if (!this.access.isMe(l.employeeId)) continue;

      // Para la persona: la respuesta a lo suyo.
      if (l.status !== 'pending' && l.decidedAt && l.decidedAt >= since) {
        const who = this.store.employees.byId(l.decidedBy)?.firstName ?? 'Un administrador';
        const approved = l.status === 'approved';
        out.push({
          id: `leave-decided-${l.id}-${l.status}`,
          icon: approved ? 'check' : 'x',
          tone: approved ? 'success' : 'danger',
          title: `${who} ${approved ? 'aprobó' : 'rechazó'} tu solicitud de ${policy(l)}`,
          body: approved ? `${range(l)}. ¡Que lo disfrutes!` : `${range(l)}. Puedes hablarlo con ${who} o pedir otras fechas.`,
          at: l.decidedAt,
          route: '/app/ausencias',
        });
      }
      // Y el día que empieza: a la playa de la oficina.
      if (l.status === 'approved' && l.from <= today && l.to >= today) {
        out.push({
          id: `leave-today-${l.id}`,
          icon: 'island',
          tone: 'brand',
          title: 'Hoy estás en la playa 🏖️',
          body: `Tu ficha está en la playa de la oficina hasta el ${shortDate(l.to)}. Tu equipo sabe que no estás.`,
          at: latest(l.decidedAt, startOfToday),
          route: '/app/oficina',
        });
      } else if (l.status === 'approved' && l.from === tomorrow) {
        out.push({
          id: `leave-tomorrow-${l.id}`,
          icon: 'island',
          tone: 'brand',
          title: 'Mañana empieza tu tiempo libre',
          body: `${capitalize(policy(l))}: ${range(l)}. Deja listo lo pendiente con tu equipo.`,
          at: latest(l.decidedAt, startOfToday),
          route: '/app/ausencias',
        });
      }
    }

    for (const k of this.store.kudos.items()) {
      if (!this.access.isMe(k.toId) || k.createdAt < since) continue;
      out.push({
        id: `kudos-${k.id}`,
        icon: 'sparkles',
        tone: 'brand',
        title: `${this.store.employees.byId(k.fromId)?.firstName ?? 'Alguien'} te reconoció · ${k.value}`,
        body: k.message,
        at: k.createdAt,
        route: '/app/reconocimientos',
      });
    }

    return out.sort((a, b) => b.at.localeCompare(a.at));
  });

  readonly unread = computed(() => {
    const seen = this.seenAt();
    // Lo que espera una decisión cuenta hasta que se resuelve, aunque ya se haya visto.
    return this.items().filter((n) => n.id.startsWith('leave-pending-') || !seen || n.at > seen).length;
  });

  isNew(n: Notice): boolean {
    const seen = this.seenAt();
    return !seen || n.at > seen;
  }

  markAllRead(): void {
    const key = this.seenKey();
    if (!key) return;
    storage.set(key, new Date().toISOString());
    this.seenTick.update((v) => v + 1);
  }
}

/** El aviso de una ausencia aprobada hoy no puede quedar antes de la aprobación. */
function latest(a: string | null | undefined, b: string): string {
  return a && a > b ? a : b;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "2026-12-14" → "14 dic". */
function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d)).replace('.', '');
}
