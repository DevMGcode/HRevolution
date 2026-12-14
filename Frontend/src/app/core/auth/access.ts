import { Injectable, computed, inject } from '@angular/core';
import { HrStore } from '../data/hr-store';
import { Employee, LeaveRequest } from '../data/models';
import { ModuleId } from '../tenant/tenant.model';

export type AccessRole = 'admin' | 'lead' | 'member';

export const ROLE_LABEL: Record<AccessRole, string> = {
  admin: 'Administrador',
  lead: 'Líder',
  member: 'Colaborador',
};

export const ROLE_HINT: Record<AccessRole, string> = {
  admin: 'Puede gestionar a todas las personas, la configuración y aprobar cualquier solicitud.',
  lead: 'Aprueba las ausencias y gestiona las metas de su equipo.',
  member: 'Edita sus datos personales, pide sus ausencias y participa en la comunidad.',
};

/** Campos del perfil que cada persona puede cambiar de sí misma (igual que en el API). */
export const PERSONAL_FIELDS = ['phone', 'photoUrl', 'social', 'skills', 'bio', 'look', 'birthday', 'workHistory'] as const;

/**
 * Permisos de quien usa la app, según su rol en la organización:
 *  - Administrador: lo asigna otro administrador; puede todo.
 *  - Líder: automático, es quien tiene personas a cargo; decide las
 *    ausencias y gestiona las metas de su equipo.
 *  - Colaborador: sus datos personales, sus ausencias y la comunidad.
 * El API aplica las mismas reglas; aquí solo se ajusta lo que se muestra.
 */
@Injectable({ providedIn: 'root' })
export class Access {
  private readonly store = inject(HrStore);

  readonly me = computed(() => this.store.me());

  /** Quienes tienen acceso de administrador. En espacios sin marcar, la cuenta original. */
  private readonly adminIds = computed(() => {
    const list = this.store.employees.items();
    const marked = list.filter((e) => e.admin).map((e) => e.id);
    if (marked.length) return new Set(marked);
    const original = list.at(-1);
    return new Set(original ? [original.id] : []);
  });

  private readonly managers = computed(
    () => new Set(this.store.employees.items().map((e) => e.managerId).filter((id): id is string => !!id)),
  );

  readonly role = computed<AccessRole>(() => {
    const me = this.me();
    return me ? this.roleOf(me) : 'admin';
  });
  readonly isAdmin = computed(() => this.role() === 'admin');
  /** Tiene equipo a cargo (también un administrador puede tenerlo). */
  readonly hasTeam = computed(() => {
    const me = this.me();
    return !!me && this.managers().has(me.id);
  });

  roleOf(e: Employee): AccessRole {
    if (this.adminIds().has(e.id)) return 'admin';
    return this.managers().has(e.id) ? 'lead' : 'member';
  }

  isMe(employeeId: string | null | undefined): boolean {
    return !!employeeId && this.me()?.id === employeeId;
  }

  isMyReport(employeeId: string | null | undefined): boolean {
    const me = this.me();
    return !!me && !!employeeId && this.store.employees.byId(employeeId)?.managerId === me.id;
  }

  // ------------------------------------------------------------ personas
  readonly canManagePeople = this.isAdmin;
  canEditProfile(employeeId: string): boolean {
    return this.isAdmin() || this.isMe(employeeId);
  }

  // ------------------------------------------------------------ ausencias
  canDecide(l: LeaveRequest): boolean {
    return l.status === 'pending' && (this.isAdmin() || this.isMyReport(l.employeeId));
  }
  canWithdraw(l: LeaveRequest): boolean {
    return l.status === 'pending' && this.isMe(l.employeeId);
  }
  canSeeLeaveDetails(l: LeaveRequest): boolean {
    return this.isAdmin() || this.isMe(l.employeeId) || this.isMyReport(l.employeeId);
  }
  /** Para quién puede pedir ausencias: un administrador para cualquiera; el resto, para sí. */
  readonly requestableFor = computed(() => {
    const list = this.store.employees.items();
    if (this.isAdmin()) return list;
    const me = this.me();
    return me ? [me] : [];
  });

  // ------------------------------------------------------------ metas
  canManageGoalsOf(employeeId: string): boolean {
    return this.isAdmin() || this.isMe(employeeId) || this.isMyReport(employeeId);
  }
  readonly goalOwners = computed(() =>
    this.store.employees.items().filter((e) => this.canManageGoalsOf(e.id)),
  );

  // ------------------------------------------------------------ módulos
  /** Comunicados, documentos, cursos, mudanzas en la oficina y configuración. */
  readonly canPublish = this.isAdmin;
  readonly canRecruit = computed(() => this.isAdmin() || this.hasTeam());

  canSeeModule(id: ModuleId): boolean {
    if (id === 'recruitment') return this.canRecruit();
    if (id === 'analytics') return this.isAdmin() || this.hasTeam();
    return true;
  }
}
