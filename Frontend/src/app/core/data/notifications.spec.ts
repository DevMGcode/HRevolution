import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { Access } from '../auth/access';
import { localIsoDate } from '../dates';
import { TenantService } from '../tenant/tenant.service';
import { HrStore } from './hr-store';
import { Employee, Kudos, LeaveRequest } from './models';
import { Notifications } from './notifications';

const day = (offset: number) => localIsoDate(new Date(Date.now() + offset * 86_400_000));
const people = [
  { id: 'laura', firstName: 'Laura', managerId: null },
  { id: 'pedro', firstName: 'Pedro', managerId: 'laura' },
] as Employee[];

function setup(meId: string, leaves: Partial<LeaveRequest>[], kudos: Partial<Kudos>[] = []) {
  localStorage.clear();
  const me = signal(meId);
  const list = signal(leaves.map((l, i) => ({ id: `l${i}`, policyId: 'vacation', days: 1, createdAt: new Date().toISOString(), ...l }) as LeaveRequest));
  const store = {
    employees: { items: signal(people), byId: (id: string | null | undefined) => people.find((e) => e.id === id) },
    leaves: { items: list },
    kudos: { items: signal(kudos as Kudos[]) },
  };
  const access = {
    me: computed(() => people.find((e) => e.id === me())),
    isMe: (id: string | null | undefined) => id === me(),
    canDecide: (l: LeaveRequest) => l.status === 'pending' && people.find((e) => e.id === l.employeeId)?.managerId === me(),
  };
  const tenant = { current: signal({ id: 'org', leavePolicies: [{ id: 'vacation', name: 'Vacaciones' }] }) };
  TestBed.configureTestingModule({
    providers: [
      { provide: HrStore, useValue: store },
      { provide: Access, useValue: access },
      { provide: TenantService, useValue: tenant },
    ],
  });
  return TestBed.inject(Notifications);
}

describe('Notifications', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('al líder le llega la solicitud pendiente de su equipo y cuenta hasta que la decide', () => {
    const n = setup('laura', [{ employeeId: 'pedro', status: 'pending', from: day(1), to: day(3), days: 3 }]);
    expect(n.items()[0].title).toBe('Pedro pidió vacaciones');
    n.markAllRead();
    expect(n.unread()).toBe(1);
  });

  it('la persona recibe la respuesta con quién decidió', () => {
    const n = setup('pedro', [
      { employeeId: 'pedro', status: 'rejected', from: day(10), to: day(10), decidedBy: 'laura', decidedAt: new Date().toISOString() },
    ]);
    expect(n.items()[0].title).toBe('Laura rechazó tu solicitud de vacaciones');
    expect(n.unread()).toBe(1);
    n.markAllRead();
    expect(n.unread()).toBe(0);
  });

  it('el día que empieza la ausencia avisa que está en la playa', () => {
    const n = setup('pedro', [{ employeeId: 'pedro', status: 'approved', from: day(0), to: day(2) }]);
    expect(n.items().map((x) => x.title)).toContain('Hoy estás en la playa 🏖️');
    expect(n.items().find((x) => x.id.startsWith('leave-today'))?.route).toBe('/app/oficina');
  });

  it('avisa el día antes y no muestra lo de otras personas', () => {
    const n = setup('pedro', [
      { employeeId: 'pedro', status: 'approved', from: day(1), to: day(1) },
      { employeeId: 'laura', status: 'approved', from: day(0), to: day(0) },
    ]);
    expect(n.items().map((x) => x.title)).toEqual(['Mañana empieza tu tiempo libre']);
  });

  it('incluye los reconocimientos recibidos', () => {
    const n = setup('pedro', [], [{ id: 'k', fromId: 'laura', toId: 'pedro', value: 'Equipo', message: 'Gracias', createdAt: new Date().toISOString() }]);
    expect(n.items()[0].title).toBe('Laura te reconoció · Equipo');
  });
});
