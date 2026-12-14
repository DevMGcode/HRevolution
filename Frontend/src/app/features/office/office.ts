import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { Employee, PawnLook, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { ToastService } from '../../shared/ui/toast.service';
import { haptic } from '../../shared/motion/motion';
import { AREA_COLORS, Pawn, defaultFace } from '../../shared/ui/pawn';

interface Person {
  id: string;
  name: string;
  first: string;
  look: PawnLook;
  role: string;
  dept: string;
  x: number;
  y: number;
  color: string;
  birthday: boolean;
  newcomer: boolean;
  away: boolean;
  delay: number;
}

interface Room {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  people: Person[];
  desks: { x: number; y: number }[];
  beach?: boolean;
}

const DESK_GAP = 78;
const COLS = 3;

/**
 * Oficina virtual isométrica: cada área es una sala con escritorios y cada
 * persona un mini avatar. Quien está de vacaciones aparece en la playa, quien
 * cumple años esta semana tiene globos y las personas nuevas llegan con
 * alfombra de bienvenida. Se puede arrastrar, hacer zoom y tocar a alguien.
 */
@Component({
  selector: 'hr-office',
  imports: [Pawn],
  templateUrl: './office.html',
  styleUrl: './office.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Office {
  private readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly tenant = inject(TenantService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly zoom = signal(1);
  private fitZoom = 1;
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  protected readonly pan = signal({ x: 0, y: 0 });
  protected readonly hover = signal<Person | null>(null);
  protected readonly org = computed(() => this.tenant.current()?.name ?? '');

  /** Momento del día para la iluminación de la escena. */
  protected readonly daypart = (() => {
    const h = new Date().getHours();
    return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'dusk' : 'night';
  })();

  constructor() {
    // Encaja la oficina completa en la pantalla (clave en celulares).
    afterNextRender(() => {
      const el = this.viewport().nativeElement;
      const sc = this.scene();
      const projW = Math.SQRT1_2 * (sc.width + sc.height);
      const projH = projW * 0.53 + 120;
      this.fitZoom = Math.max(0.45, Math.min(1, (el.clientWidth / projW) * 0.95, (el.clientHeight / projH) * 0.95));
      this.zoom.set(this.fitZoom);
    });
  }

  private isBirthdayWeek(e: Employee): boolean {
    if (!e.birthday) return false;
    const now = new Date();
    const [m, d] = e.birthday.split('-').map(Number);
    for (let i = 0; i < 7; i++) {
      const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      if (t.getMonth() + 1 === m && t.getDate() === d) return true;
    }
    return false;
  }

  /**
   * Ficha elegida por la persona. En vacaciones lleva gafas de sol y en la
   * semana de su cumpleaños, gorro de fiesta (si no eligió otro gorro).
   */
  private lookFor(e: Employee, birthday: boolean, away: boolean): PawnLook {
    const look: PawnLook = { face: defaultFace(e.id), ...e.look };
    if (away) look.glasses = 'sol';
    if (birthday && (!look.hat || look.hat === 'ninguno')) {
      look.hat = 'fiesta';
      look.hatColor = '#ec4899';
    }
    return look;
  }

  protected readonly scene = computed(() => {
    const people = this.store.employees.items();
    const away = new Set(this.store.onLeaveToday().map((e) => e.id));
    for (const e of people) if (e.status === 'leave') away.add(e.id);
    const depts = [...new Set(people.map((e) => e.department))].sort();
    const color = (d: string) => AREA_COLORS[depts.indexOf(d) % AREA_COLORS.length];

    const toPerson = (e: Employee, i: number): Person => {
      const birthday = this.isBirthdayWeek(e);
      return {
        id: e.id,
        name: fullName(e),
        first: e.firstName,
        look: this.lookFor(e, birthday, away.has(e.id)),
        role: e.role,
        dept: e.department,
        x: 0,
        y: 0,
        color: color(e.department),
        birthday,
        newcomer: e.status === 'onboarding',
        away: away.has(e.id),
        delay: (i * 0.37) % 3,
      };
    };

    const rooms: Room[] = [];
    const gridCols = Math.max(2, Math.ceil(Math.sqrt(depts.length + 1)));
    let col = 0;
    let rowY = 0;
    let rowH = 0;
    let x = 0;
    const place = (room: Room) => {
      if (col >= gridCols) {
        col = 0;
        x = 0;
        rowY += rowH + 70;
        rowH = 0;
      }
      room.x = x;
      room.y = rowY;
      x += room.w + 70;
      rowH = Math.max(rowH, room.h);
      col++;
      rooms.push(room);
    };

    depts.forEach((d) => {
      const list = people.filter((e) => e.department === d);
      const seats = Math.max(list.length, 3);
      const rows = Math.ceil(seats / COLS);
      const room: Room = {
        name: d,
        x: 0,
        y: 0,
        w: COLS * DESK_GAP + 50,
        h: rows * DESK_GAP + 84,
        color: color(d),
        people: [],
        desks: [],
      };
      for (let i = 0; i < seats; i++) room.desks.push({ x: 40 + (i % COLS) * DESK_GAP, y: 62 + Math.floor(i / COLS) * DESK_GAP });
      list.forEach((e, i) => {
        const p = toPerson(e, i);
        if (p.away) return;
        p.x = room.desks[i].x + 18;
        p.y = room.desks[i].y + 44;
        room.people.push(p);
      });
      place(room);
    });

    const beachPeople = people.filter((e) => away.has(e.id));
    const beach: Room = {
      name: 'De vacaciones',
      x: 0,
      y: 0,
      w: COLS * DESK_GAP + 50,
      h: Math.max(2, Math.ceil(beachPeople.length / COLS)) * DESK_GAP + 70,
      color: '#f5d08a',
      people: beachPeople.map((e, i) => ({ ...toPerson(e, i), x: 50 + (i % COLS) * DESK_GAP, y: 90 + Math.floor(i / COLS) * DESK_GAP })),
      desks: [],
      beach: true,
    };
    place(beach);

    const width = Math.max(...rooms.map((r) => r.x + r.w));
    const height = Math.max(...rooms.map((r) => r.y + r.h));
    const all = rooms.flatMap((r) => r.people);
    return {
      rooms,
      width,
      height,
      counts: {
        here: all.filter((p) => !p.away).length,
        away: beachPeople.length,
        birthdays: all.filter((p) => p.birthday).length,
        newcomers: all.filter((p) => p.newcomer).length,
      },
    };
  });

  // ------------------------------------------------------------------ gestos
  //
  // El panel NO captura el puntero al tocar: así un toque llega a la persona y
  // abre su perfil. Solo al superar el umbral de movimiento se captura para
  // recorrer la oficina. Mantener presionada a una persona (o arrastrarla con
  // el mouse) la levanta para mudarla a otra sala.

  private pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private pinch = 0;
  private panning = false;
  private holdTimer: ReturnType<typeof setTimeout> | undefined;
  private candidate: { person: Person; room: string; pointerId: number; mouse: boolean } | null = null;

  /** Persona levantada y posición del puntero (para dibujarla flotando). */
  protected readonly carrying = signal<{ person: Person; room: string; x: number; y: number } | null>(null);
  /** Sala sobre la que se soltaría. */
  protected readonly dropTarget = signal<string | null>(null);

  protected down(e: PointerEvent): void {
    this.moved = 0;
    const target = e.target as HTMLElement;
    if (target.closest('a, .ctl')) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.cancelHold();
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      return;
    }
    const pawn = target.closest<HTMLElement>('.pawn');
    // Mudar a alguien de sala cambia su área: solo lo hace un administrador.
    if (pawn && this.access.isAdmin()) {
      const person = this.findPerson(pawn.dataset['id']);
      if (person) {
        // El origen es el área de la persona (también si está en la playa).
        this.candidate = { person, room: person.dept, pointerId: e.pointerId, mouse: e.pointerType === 'mouse' };
        // En pantallas táctiles se levanta con una pulsación larga.
        if (!this.candidate.mouse) this.holdTimer = setTimeout(() => this.pickUp(e.clientX, e.clientY), 320);
      }
    }
  }

  protected move(e: PointerEvent): void {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.carrying()) {
      this.carrying.update((c) => c && { ...c, x: e.clientX, y: e.clientY });
      this.dropTarget.set(this.roomAt(e.clientX, e.clientY));
      return;
    }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch) this.setZoom(this.zoom() * (d / this.pinch));
      this.pinch = d;
      return;
    }
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.moved <= 8) return;

    // Con mouse, arrastrar sobre una persona la levanta directamente.
    if (this.candidate?.mouse) {
      this.pickUp(e.clientX, e.clientY);
      return;
    }
    this.cancelHold();
    if (!this.panning) {
      this.panning = true;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* el puntero ya no existe */
      }
    }
    this.pan.update((p) => ({ x: p.x + dx, y: p.y + dy }));
  }

  protected up(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = 0;
    this.cancelHold();
    const c = this.carrying();
    if (c) {
      this.moved = 99; // evita que el click posterior abra el perfil
      this.drop(c.person, c.room, this.roomAt(e.clientX, e.clientY));
      this.carrying.set(null);
      this.dropTarget.set(null);
    }
    if (!this.pointers.size) this.panning = false;
  }

  private pickUp(x: number, y: number): void {
    const c = this.candidate;
    if (!c) return;
    this.candidate = null;
    haptic([12, 30, 12]);
    this.hover.set(null);
    try {
      this.viewport().nativeElement.setPointerCapture(c.pointerId);
    } catch {
      /* sin captura igual funciona mientras el puntero siga dentro */
    }
    this.carrying.set({ person: c.person, room: c.room, x, y });
    this.dropTarget.set(c.room);
  }

  private cancelHold(): void {
    clearTimeout(this.holdTimer);
    if (!this.carrying()) this.candidate = null;
  }

  private drop(p: Person, from: string, to: string | null): void {
    if (!to || to === from) return;
    this.store.employees.update(p.id, { department: to });
    haptic([10, 40, 20]);
    const msg = p.away ? `${p.first} se mudó a ${to}: lo verás allí al volver de vacaciones` : `${p.first} se mudó a ${to}`;
    this.toast.show(msg, 'success', {
      label: 'Deshacer',
      run: () => this.store.employees.update(p.id, { department: from }),
    });
  }

  /** Sala (no playa) bajo el puntero; el mundo está en 3D, así que se pregunta al navegador. */
  private roomAt(x: number, y: number): string | null {
    const vp = this.viewport().nativeElement;
    vp.classList.add('picking');
    const floor = document.elementsFromPoint(x, y).find((n) => n.classList.contains('floor'));
    vp.classList.remove('picking');
    const room = floor?.closest<HTMLElement>('.room');
    return room && !room.classList.contains('beach') ? (room.dataset['room'] ?? null) : null;
  }

  private findPerson(id: string | undefined): Person | undefined {
    return this.scene().rooms.flatMap((r) => r.people).find((p) => p.id === id);
  }

  protected wheel(e: WheelEvent): void {
    e.preventDefault();
    this.setZoom(this.zoom() * Math.exp(-e.deltaY * 0.0012));
  }

  protected setZoom(z: number): void {
    this.zoom.set(Math.max(0.45, Math.min(2.2, z)));
  }

  protected reset(): void {
    this.zoom.set(this.fitZoom);
    this.pan.set({ x: 0, y: 0 });
  }

  protected open(p: Person): void {
    if (this.moved > 8) return;
    haptic(10);
    void this.router.navigate(['/app/personas', p.id]);
  }
}
