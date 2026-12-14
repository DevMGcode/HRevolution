import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { HrStore } from '../data/hr-store';
import { Employee, LeaveRequest } from '../data/models';
import { Access } from './access';

const person = (id: string, extra: Partial<Employee> = {}) => ({ id, firstName: id, managerId: null, ...extra }) as Employee;
const leave = (employeeId: string, status: LeaveRequest['status'] = 'pending') => ({ id: `l-${employeeId}`, employeeId, status }) as LeaveRequest;

/** Equipo: Ana administra, Laura lidera a Pedro, Sofía no tiene líder. */
function setup(meId: string, people = [person('pedro', { managerId: 'laura' }), person('sofia'), person('laura'), person('ana', { admin: true })]) {
  const list = signal(people);
  const me = signal(meId);
  const store = {
    employees: { items: list, byId: (id: string | null | undefined) => list().find((e) => e.id === id) },
    me: computed(() => list().find((e) => e.id === me()) ?? null),
  };
  TestBed.configureTestingModule({ providers: [{ provide: HrStore, useValue: store }] });
  return TestBed.inject(Access);
}

describe('Access', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('deduce el rol: administrador asignado, líder si tiene equipo, colaborador el resto', () => {
    const access = setup('pedro');
    expect(access.role()).toBe('member');
    expect(access.roleOf(person('laura'))).toBe('lead');
    expect(access.roleOf(person('ana'))).toBe('admin');
  });

  it('el colaborador edita solo su perfil, pide para sí y no decide ausencias', () => {
    const access = setup('pedro');
    expect(access.canEditProfile('pedro')).toBe(true);
    expect(access.canEditProfile('sofia')).toBe(false);
    expect(access.requestableFor().map((e) => e.id)).toEqual(['pedro']);
    expect(access.canDecide(leave('pedro'))).toBe(false);
    expect(access.canWithdraw(leave('pedro'))).toBe(true);
    expect(access.canWithdraw(leave('pedro', 'approved'))).toBe(false);
    expect(access.canSeeModule('recruitment')).toBe(false);
  });

  it('el líder decide solo las ausencias de su equipo y ve sus motivos', () => {
    const access = setup('laura');
    expect(access.canDecide(leave('pedro'))).toBe(true);
    expect(access.canDecide(leave('sofia'))).toBe(false);
    expect(access.canSeeLeaveDetails(leave('pedro'))).toBe(true);
    expect(access.canSeeLeaveDetails(leave('sofia'))).toBe(false);
    expect(access.goalOwners().map((e) => e.id).sort()).toEqual(['laura', 'pedro']);
    expect(access.canSeeModule('recruitment')).toBe(true);
    expect(access.canPublish()).toBe(false);
  });

  it('el administrador gestiona todo', () => {
    const access = setup('ana');
    expect(access.canDecide(leave('sofia'))).toBe(true);
    expect(access.canEditProfile('pedro')).toBe(true);
    expect(access.canManagePeople()).toBe(true);
    expect(access.canPublish()).toBe(true);
  });

  it('en espacios sin administradores marcados lo es la cuenta original (la última del directorio)', () => {
    const access = setup('ana', [person('pedro'), person('ana')]);
    expect(access.isAdmin()).toBe(true);
    expect(access.roleOf(person('pedro'))).toBe('member');
  });
});
