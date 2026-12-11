import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Employee, Kudos } from '../../core/data/models';
import { haptic, prefersReducedMotion } from '../../shared/motion/motion';

interface Node {
  id: string;
  name: string;
  initials: string;
  role: string;
  group: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  links: Set<string>;
}

interface Link {
  a: Node;
  b: Node;
  kind: 'kudos' | 'manager';
  speed: number;
  offset: number;
}

interface Cluster {
  name: string;
  x: number;
  y: number;
  color: string;
  count: number;
}

const PALETTE = ['#22d3ee', '#f472b6', '#fbbf24', '#34d399', '#60a5fa', '#fb7185', '#a3e635', '#c084fc'];

/**
 * Constelación del equipo: cada persona es una estrella agrupada por área y
 * los kudos viajan como haces de luz entre ellas. Se puede arrastrar, hacer
 * zoom (rueda o pellizco) y tocar una estrella para abrir su perfil.
 * Se dibuja en canvas para que sea fluida también en celulares.
 */
@Component({
  selector: 'hr-constellation',
  template: `
    <div class="stage" #stage>
      <canvas
        #canvas
        (pointerdown)="down($event)"
        (pointermove)="move($event)"
        (pointerup)="up($event)"
        (pointercancel)="up($event)"
        (pointerleave)="leave()"
        (wheel)="wheel($event)"
        role="img"
        [attr.aria-label]="'Constelación del equipo con ' + employees().length + ' personas'"
      ></canvas>

      @if (hover(); as h) {
        <div class="tip" [class.below]="h.below" [style.left.px]="h.x" [style.top.px]="h.y">
          <strong>{{ h.name }}</strong>
          <small>{{ h.role }}</small>
          <em>{{ h.links }} {{ h.links === 1 ? 'conexión' : 'conexiones' }}</em>
        </div>
      }

      <div class="legend">
        <span><i class="k"></i> Kudos</span>
        <span><i class="m"></i> Líder</span>
      </div>
      <div class="controls">
        <button type="button" (click)="zoomBy(1.25)" aria-label="Acercar">+</button>
        <button type="button" (click)="zoomBy(0.8)" aria-label="Alejar">−</button>
        <button type="button" (click)="fit()" aria-label="Centrar">⤢</button>
      </div>
      <p class="hint">Arrastra para moverte · pellizca o usa la rueda para acercar · toca una estrella</p>
    </div>

    <ul class="sr-only">
      @for (e of employees(); track e.id) {
        <li><button type="button" (click)="open.emit(e.id)">{{ e.firstName }} {{ e.lastName }}, {{ e.role }}</button></li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }
    .stage {
      position: relative;
      height: clamp(440px, calc(100dvh - 370px), 820px);
      border-radius: var(--radius-lg);
      overflow: hidden;
      border: 1px solid var(--border);
      background:
        radial-gradient(1200px 600px at 50% 40%, color-mix(in oklch, var(--brand) 22%, transparent), transparent 70%),
        radial-gradient(800px 400px at 85% 90%, color-mix(in oklch, var(--accent) 16%, transparent), transparent 70%),
        #07060f;
      box-shadow: inset 0 0 120px rgb(0 0 0 / 0.6);
    }
    canvas {
      width: 100%;
      height: 100%;
      display: block;
      touch-action: none;
      cursor: grab;
    }
    canvas:active {
      cursor: grabbing;
    }
    .tip {
      position: absolute;
      transform: translate(-50%, calc(-100% - 22px));
      display: grid;
      gap: 2px;
      padding: 10px 14px;
      border-radius: 14px;
      background: rgb(16 14 30 / 0.82);
      backdrop-filter: blur(10px);
      border: 1px solid rgb(255 255 255 / 0.14);
      color: #fff;
      pointer-events: none;
      white-space: nowrap;
      animation: tip-in 160ms ease-out;
      box-shadow: 0 18px 40px -12px rgb(0 0 0 / 0.7);
    }
    .tip.below {
      transform: translate(-50%, 22px);
      animation: none;
    }
    .tip small {
      color: rgb(255 255 255 / 0.7);
      font-size: 12px;
    }
    .tip em {
      font-style: normal;
      font-size: 11px;
      color: #fbbf24;
      font-weight: 700;
    }
    @keyframes tip-in {
      from {
        opacity: 0;
        transform: translate(-50%, calc(-100% - 12px)) scale(0.96);
      }
    }
    .legend,
    .controls,
    .hint {
      position: absolute;
      color: rgb(255 255 255 / 0.75);
      font-size: 12px;
    }
    .legend {
      top: 14px;
      left: 16px;
      display: flex;
      gap: 14px;
    }
    .legend span {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .legend i {
      width: 18px;
      height: 2px;
      border-radius: 2px;
    }
    .legend .k {
      background: linear-gradient(90deg, transparent, #fbbf24);
      box-shadow: 0 0 8px #fbbf24;
    }
    .legend .m {
      background: rgb(255 255 255 / 0.35);
    }
    .controls {
      right: 14px;
      bottom: 14px;
      display: grid;
      gap: 6px;
    }
    .controls button {
      width: 38px;
      height: 38px;
      border-radius: 12px;
      border: 1px solid rgb(255 255 255 / 0.16);
      background: rgb(255 255 255 / 0.08);
      backdrop-filter: blur(8px);
      color: #fff;
      font-size: 18px;
      cursor: pointer;
      transition: background-color 0.2s ease, transform 0.2s ease;
    }
    .controls button:hover {
      background: rgb(255 255 255 / 0.18);
      transform: scale(1.06);
    }
    .hint {
      left: 16px;
      bottom: 12px;
      right: 70px;
      margin: 0;
      opacity: 0.7;
    }
    @media (max-width: 640px) {
      .stage {
        height: calc(100dvh - 300px);
        min-height: 420px;
      }
      .hint {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Constellation {
  readonly employees = input.required<Employee[]>();
  readonly kudos = input<Kudos[]>([]);
  readonly open = output<string>();

  protected readonly hover = signal<{ name: string; role: string; links: number; x: number; y: number; below: boolean } | null>(null);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stageRef = viewChild.required<ElementRef<HTMLDivElement>>('stage');
  private readonly destroyRef = inject(DestroyRef);

  private ctx!: CanvasRenderingContext2D;
  private nodes: Node[] = [];
  private links: Link[] = [];
  private clusters: Cluster[] = [];
  private byId = new Map<string, Node>();
  private w = 0;
  private h = 0;
  private dpr = 1;
  private view = { x: 0, y: 0, k: 1 };
  private target = { x: 0, y: 0, k: 1 };
  private pointers = new Map<number, { x: number; y: number }>();
  private dragMoved = 0;
  private pinchDist = 0;
  private hot: Node | null = null;
  private raf = 0;
  private t = 0;
  private intro = 0;
  private visible = true;
  private readonly still = prefersReducedMotion();
  private glow = new Map<string, HTMLCanvasElement>();
  private font = 'sans-serif';
  private shape = false;
  private stars: { x: number; y: number; r: number; p: number }[] = [];

  constructor() {
    afterNextRender(() => {
      this.ctx = this.canvasRef().nativeElement.getContext('2d')!;
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.stageRef().nativeElement);
      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible) this.loop();
      });
      io.observe(this.stageRef().nativeElement);
      this.destroyRef.onDestroy(() => {
        ro.disconnect();
        io.disconnect();
        cancelAnimationFrame(this.raf);
      });
      this.resize();
      this.shape = this.h > this.w;
      this.build();
      this.fit(true);
      this.loop();
    });

    effect(() => {
      this.employees();
      this.kudos();
      if (this.ctx) {
        this.build();
        this.fit(true);
      }
    });
  }

  // ------------------------------------------------------------------ modelo

  private build(): void {
    const people = this.employees();
    this.font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const groups = [...new Set(people.map((e) => e.department))].sort();
    const brand = getComputedStyle(this.stageRef().nativeElement).getPropertyValue('--brand').trim() || '#8b5cf6';
    const R = 120 + groups.length * 18;
    // Distribuye las áreas según la forma de la pantalla (ancha o vertical).
    const tall = this.h > this.w;
    const ax = tall ? 0.85 : 1.35;
    const ay = tall ? 1.45 : 1;
    this.clusters = groups.map((name, i) => {
      const a = (i / groups.length) * Math.PI * 2 - Math.PI / 2;
      return {
        name,
        x: Math.cos(a) * R * ax,
        y: Math.sin(a) * R * ay,
        color: i === 0 ? brand : PALETTE[(i - 1) % PALETTE.length],
        count: 0,
      };
    });

    this.byId.clear();
    this.nodes = people.map((e, i) => {
      const g = groups.indexOf(e.department);
      const c = this.clusters[g];
      c.count++;
      const reports = people.filter((p) => p.managerId === e.id).length;
      const node: Node = {
        id: e.id,
        name: `${e.firstName} ${e.lastName}`,
        initials: (e.firstName[0] ?? '') + (e.lastName[0] ?? ''),
        role: e.role,
        group: g,
        x: c.x + Math.cos(i * 2.4) * 40,
        y: c.y + Math.sin(i * 2.4) * 40,
        vx: 0,
        vy: 0,
        r: 21 + Math.min(reports, 4) * 3,
        phase: Math.random() * Math.PI * 2,
        links: new Set(),
      };
      this.byId.set(e.id, node);
      return node;
    });

    this.links = [];
    const seen = new Set<string>();
    for (const e of people) {
      const a = this.byId.get(e.id);
      const b = e.managerId ? this.byId.get(e.managerId) : undefined;
      if (a && b) this.addLink(a, b, 'manager', seen);
    }
    for (const k of this.kudos()) {
      const a = this.byId.get(k.fromId);
      const b = this.byId.get(k.toId);
      if (a && b && a !== b) this.addLink(a, b, 'kudos', seen);
    }

    // Simulación de fuerzas precalculada: el resultado queda estable y
    // luego solo "respira" suavemente.
    for (let it = 0; it < 260; it++) this.tick(1 - it / 260);
    this.intro = this.still ? 1 : 0;

    const spread = R * 2.6;
    this.stars = Array.from({ length: 160 }, () => ({
      x: (Math.random() - 0.5) * spread * 2,
      y: (Math.random() - 0.5) * spread * 1.5,
      r: Math.random() * 1.2 + 0.2,
      p: Math.random() * Math.PI * 2,
    }));
  }

  private addLink(a: Node, b: Node, kind: Link['kind'], seen: Set<string>): void {
    const key = [kind, ...[a.id, b.id].sort()].join(':');
    if (seen.has(key)) return;
    seen.add(key);
    a.links.add(b.id);
    b.links.add(a.id);
    this.links.push({ a, b, kind, speed: 0.12 + Math.random() * 0.12, offset: Math.random() });
  }

  private tick(alpha: number): void {
    const n = this.nodes;
    for (let i = 0; i < n.length; i++) {
      const p = n[i];
      const c = this.clusters[p.group];
      p.vx += (c.x - p.x) * 0.012 * alpha;
      p.vy += (c.y - p.y) * 0.012 * alpha;
      for (let j = i + 1; j < n.length; j++) {
        const q = n[j];
        let dx = q.x - p.x;
        let dy = q.y - p.y;
        const d2 = dx * dx + dy * dy || 0.01;
        const min = (p.r + q.r) * 2.4;
        if (d2 < min * min * 4) {
          const f = (min * min) / d2 * 0.06 * alpha;
          dx *= f;
          dy *= f;
          p.vx -= dx;
          p.vy -= dy;
          q.vx += dx;
          q.vy += dy;
        }
      }
    }
    for (const l of this.links) {
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const f = 0.0008 * alpha * (l.kind === 'manager' ? 1 : 0.5);
      l.a.vx += dx * f;
      l.a.vy += dy * f;
      l.b.vx -= dx * f;
      l.b.vy -= dy * f;
    }
    for (const p of n) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.7;
      p.vy *= 0.7;
    }
  }

  // ------------------------------------------------------------------ vista

  private resize(): void {
    const el = this.stageRef().nativeElement;
    const canvas = this.canvasRef().nativeElement;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = el.clientWidth;
    this.h = el.clientHeight;
    canvas.width = Math.round(this.w * this.dpr);
    canvas.height = Math.round(this.h * this.dpr);
    // Si la pantalla gira (vertical ↔ horizontal), se reacomoda el mapa.
    if (this.nodes.length && this.shape !== this.h > this.w) {
      this.shape = this.h > this.w;
      this.build();
      this.fit(true);
    }
    if (this.still) this.draw();
  }

  protected fit(instant = false): void {
    if (!this.nodes.length || !this.w) return;
    const xs = this.nodes.map((n) => n.x);
    const ys = this.nodes.map((n) => n.y);
    const minX = Math.min(...xs) - 80;
    const maxX = Math.max(...xs) + 80;
    const minY = Math.min(...ys) - 80;
    const maxY = Math.max(...ys) + 80;
    const k = Math.min(this.w / (maxX - minX), this.h / (maxY - minY), 1.6);
    this.target = { k, x: -((minX + maxX) / 2) * k, y: -((minY + maxY) / 2) * k };
    if (instant) this.view = { ...this.target };
    this.kick();
  }

  protected zoomBy(f: number, cx = this.w / 2, cy = this.h / 2): void {
    const k = Math.max(0.35, Math.min(4, this.target.k * f));
    const r = k / this.target.k;
    const ox = cx - this.w / 2;
    const oy = cy - this.h / 2;
    this.target = { k, x: ox - (ox - this.target.x) * r, y: oy - (oy - this.target.y) * r };
    this.kick();
  }

  private toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.w / 2 - this.view.x) / this.view.k, y: (sy - this.h / 2 - this.view.y) / this.view.k };
  }

  private toScreen(x: number, y: number): { x: number; y: number } {
    return { x: x * this.view.k + this.view.x + this.w / 2, y: y * this.view.k + this.view.y + this.h / 2 };
  }

  private pick(sx: number, sy: number): Node | null {
    const p = this.toWorld(sx, sy);
    let best: Node | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < n.r + 10 / this.view.k && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ gestos

  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvasRef().nativeElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  protected down(e: PointerEvent): void {
    try {
      (e.target as Element).setPointerCapture(e.pointerId);
    } catch {
      // Sin captura disponible.
    }
    this.pointers.set(e.pointerId, this.local(e));
    this.dragMoved = 0;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  protected move(e: PointerEvent): void {
    const p = this.local(e);
    const prev = this.pointers.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === 'mouse') this.setHot(this.pick(p.x, p.y));
      return;
    }
    if (this.pointers.size === 2) {
      this.pointers.set(e.pointerId, p);
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDist) this.zoomBy(d / this.pinchDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
      this.pinchDist = d;
      this.view = { ...this.target };
      this.dragMoved = 99;
      return;
    }
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    this.dragMoved += Math.abs(dx) + Math.abs(dy);
    this.target.x += dx;
    this.target.y += dy;
    this.view.x += dx;
    this.view.y += dy;
    this.pointers.set(e.pointerId, p);
    this.kick();
  }

  protected up(e: PointerEvent): void {
    const had = this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinchDist = 0;
    if (!had || this.dragMoved > 8 || e.type === 'pointercancel') return;
    const p = this.local(e);
    const n = this.pick(p.x, p.y);
    if (!n) {
      this.setHot(null);
      return;
    }
    if (e.pointerType !== 'mouse' && this.hot !== n) {
      // En táctil, el primer toque ilumina; el segundo abre el perfil.
      haptic(8);
      this.setHot(n);
      return;
    }
    haptic(12);
    this.open.emit(n.id);
  }

  protected leave(): void {
    if (!this.pointers.size) this.setHot(null);
  }

  protected wheel(e: WheelEvent): void {
    e.preventDefault();
    const p = this.local(e);
    this.zoomBy(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
  }

  private setHot(n: Node | null): void {
    if (this.hot === n) return;
    this.hot = n;
    this.canvasRef().nativeElement.style.cursor = n ? 'pointer' : '';
    this.updateTip();
    this.kick();
  }

  private updateTip(): void {
    const n = this.hot;
    if (!n) {
      this.hover.set(null);
      return;
    }
    const top = this.toScreen(n.x, n.y - n.r);
    const below = top.y < 110;
    const s = below ? this.toScreen(n.x, n.y + n.r) : top;
    const x = Math.max(90, Math.min(this.w - 90, s.x));
    this.hover.set({ name: n.name, role: n.role, links: n.links.size, x, y: s.y, below });
  }

  // ------------------------------------------------------------------ render

  private kick(): void {
    if (this.still) {
      this.view = { ...this.target };
      this.draw();
    } else this.loop();
  }

  private loop(): void {
    if (this.raf || !this.ctx || this.still) {
      if (this.still && this.ctx) this.draw();
      return;
    }
    const step = () => {
      this.raf = 0;
      if (!this.visible) return;
      this.t += 1 / 60;
      this.intro = Math.min(1, this.intro + 0.018);
      const v = this.view;
      const g = this.target;
      v.x += (g.x - v.x) * 0.18;
      v.y += (g.y - v.y) * 0.18;
      v.k += (g.k - v.k) * 0.18;
      this.draw();
      if (this.hot) this.updateTip();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private sprite(color: string): HTMLCanvasElement {
    let s = this.glow.get(color);
    if (s) return s;
    s = document.createElement('canvas');
    s.width = s.height = 128;
    const g = s.getContext('2d')!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, color);
    grd.addColorStop(0.25, color + 'aa');
    grd.addColorStop(1, color + '00');
    g.globalAlpha = 0.9;
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    this.glow.set(color, s);
    return s;
  }

  private hex(color: string): string {
    // Normaliza cualquier color CSS a #rrggbb para poder añadir transparencia.
    if (/^#[0-9a-f]{6}$/i.test(color)) return color;
    const c = document.createElement('canvas').getContext('2d')!;
    c.fillStyle = color;
    const v = c.fillStyle as string;
    return /^#[0-9a-f]{6}$/i.test(v) ? v : '#8b5cf6';
  }

  private draw(): void {
    const ctx = this.ctx;
    const { k, x, y } = this.view;
    const t = this.still ? 0 : this.t;
    const ease = 1 - Math.pow(1 - this.intro, 3);
    const hot = this.hot;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.translate(this.w / 2 + x, this.h / 2 + y);

    // Estrellas de fondo con parallax leve.
    ctx.save();
    ctx.scale(k * 0.6 + 0.4, k * 0.6 + 0.4);
    for (const s of this.stars) {
      ctx.globalAlpha = 0.25 + Math.sin(t * 1.5 + s.p) * 0.2;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.scale(k, k);

    const pos = (n: Node) => {
      const c = this.clusters[n.group];
      const bob = Math.sin(t * 0.8 + n.phase) * 3;
      return { x: c.x + (n.x - c.x) * ease, y: c.y + (n.y - c.y) * ease + bob };
    };

    // Nebulosas de cada área.
    for (const c of this.clusters) {
      const col = this.hex(c.color);
      const size = 150 + c.count * 22;
      ctx.globalAlpha = 0.22 * ease;
      ctx.drawImage(this.sprite(col), c.x - size, c.y - size, size * 2, size * 2);
    }

    // Conexiones.
    ctx.lineCap = 'round';
    for (const l of this.links) {
      const a = pos(l.a);
      const b = pos(l.b);
      const lit = hot && (l.a === hot || l.b === hot);
      const dim = hot && !lit;
      const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.15;
      const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.15;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      if (l.kind === 'kudos') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = (lit ? 2.4 : 1.2) / Math.sqrt(k);
        ctx.globalAlpha = (dim ? 0.06 : lit ? 0.9 : 0.35) * ease;
      } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (lit ? 1.6 : 0.8) / Math.sqrt(k);
        ctx.globalAlpha = (dim ? 0.04 : lit ? 0.6 : 0.16) * ease;
      }
      ctx.stroke();

      // Haz de luz que viaja por los kudos.
      if (l.kind === 'kudos' && !dim) {
        const p = (t * l.speed + l.offset) % 1;
        const q = 1 - p;
        const px = q * q * a.x + 2 * q * p * mx + p * p * b.x;
        const py = q * q * a.y + 2 * q * p * my + p * p * b.y;
        ctx.globalAlpha = (lit ? 1 : 0.8) * ease;
        ctx.drawImage(this.sprite('#fbbf24'), px - 10, py - 10, 20, 20);
      }
    }

    // Estrellas (personas).
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const n of this.nodes) {
      const p = pos(n);
      const col = this.hex(this.clusters[n.group].color);
      const isHot = n === hot;
      const near = hot && hot.links.has(n.id);
      const dim = hot && !isHot && !near;
      const pulse = 1 + Math.sin(t * 2 + n.phase) * 0.04;
      const r = n.r * (isHot ? 1.35 : 1) * pulse * (0.4 + 0.6 * ease);

      ctx.globalAlpha = (dim ? 0.25 : isHot ? 1 : 0.75) * ease;
      ctx.drawImage(this.sprite(col), p.x - r * 2.6, p.y - r * 2.6, r * 5.2, r * 5.2);

      ctx.globalAlpha = (dim ? 0.35 : 1) * ease;
      const grd = ctx.createLinearGradient(p.x - r, p.y - r, p.x + r, p.y + r);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(0.35, col);
      grd.addColorStop(1, col);
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (isHot || near) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2 / k;
        ctx.stroke();
      }

      if (k * r > 9) {
        ctx.fillStyle = '#0b0a16';
        ctx.font = `800 ${Math.round(r * 0.72)}px ${this.font}`;
        ctx.fillText(n.initials, p.x, p.y + 0.5);
      }
      if (k > 0.45 && !dim) {
        ctx.globalAlpha = (isHot ? 1 : 0.8) * ease;
        ctx.fillStyle = '#fff';
        ctx.font = `600 ${Math.round(12 / Math.sqrt(k)) + 1}px ${this.font}`;
        ctx.fillText(n.name.split(' ')[0], p.x, p.y + r + 13 / Math.sqrt(k));
      }
    }

    // Nombres de las áreas.
    ctx.font = `800 ${Math.round(14 / Math.sqrt(k))}px ${this.font}`;
    for (const c of this.clusters) {
      const ys = this.nodes.filter((n) => this.clusters[n.group] === c).map((n) => n.y);
      const top = Math.min(...ys, c.y) - 46;
      ctx.globalAlpha = (hot ? 0.35 : 0.9) * ease;
      ctx.fillStyle = this.hex(c.color);
      ctx.fillText(c.name.toUpperCase(), c.x, top);
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
