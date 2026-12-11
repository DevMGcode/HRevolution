import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { prefersReducedMotion } from '../../shared/motion/motion';

interface Dot {
  x: number;
  y: number;
  z: number;
  /** Persona destacada (anillo + iniciales). */
  label?: string;
  hue: number;
}

interface Beam {
  a: number;
  b: number;
  t: number;
  speed: number;
}

const LABELS = ['AR', 'CM', 'LS', 'NV', 'IP', 'SR', 'MC', 'TH', 'VG', 'DC'];

/**
 * "Constelación humana": una esfera de personas que gira en 3D. Los haces de
 * luz que viajan entre ellas son reconocimientos. Toma los colores de marca
 * (--brand / --accent) en vivo, reacciona al puntero y se detiene cuando no
 * está en pantalla o la pestaña está oculta. Con "reducir movimiento" se
 * dibuja un único cuadro estático.
 */
@Component({
  selector: 'hr-hero-scene',
  template: `<canvas #cv aria-hidden="true"></canvas>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      display: block;
      pointer-events: none;
    }

    canvas {
      width: 100%;
      height: 100%;
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroScene {
  /** Centra la esfera en vez de llevarla a la derecha (paneles angostos). */
  readonly centered = input(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private ctx!: CanvasRenderingContext2D;
  private dots: Dot[] = [];
  private beams: Beam[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private rotY = 0;
  private tiltX = -0.25;
  private target = { x: 0, y: 0 };
  private pointer = { x: 0, y: 0 };
  private frame = 0;
  private visible = true;
  private colors = { brand: '#772bfc', accent: '#454bff' };
  private rgb: Record<string, [number, number, number]> = {};
  private colorTick = 0;
  private lastBeam = 0;

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const cv = this.canvas().nativeElement;
      this.ctx = cv.getContext('2d')!;
      this.build();
      this.resize();
      this.readColors();

      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.host);
      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible) this.loop();
      });
      io.observe(this.host);
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        this.target = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 };
      };
      const onVis = () => !document.hidden && this.loop();
      addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('visibilitychange', onVis);
      destroy.onDestroy(() => {
        cancelAnimationFrame(this.frame);
        ro.disconnect();
        io.disconnect();
        removeEventListener('pointermove', onMove);
        document.removeEventListener('visibilitychange', onVis);
      });

      if (prefersReducedMotion()) this.draw(0);
      else this.loop();
    });
  }

  /** Puntos repartidos de forma uniforme sobre la esfera (espiral de Fibonacci). */
  private build(): void {
    const n = innerWidth < 700 ? 150 : 240;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      this.dots.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r, hue: Math.random() });
    }
    // Personas destacadas repartidas por la esfera.
    LABELS.forEach((label, i) => (this.dots[Math.floor(((i + 0.5) / LABELS.length) * n)].label = label));
  }

  private resize(): void {
    const cv = this.canvas().nativeElement;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = this.host.clientWidth;
    this.h = this.host.clientHeight;
    cv.width = this.w * this.dpr;
    cv.height = this.h * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (prefersReducedMotion()) this.draw(0);
  }

  private readColors(): void {
    const cs = getComputedStyle(this.host);
    this.colors = {
      brand: cs.getPropertyValue('--brand').trim() || this.colors.brand,
      accent: cs.getPropertyValue('--accent').trim() || this.colors.accent,
    };
    // Se normalizan a RGB una sola vez: el lienzo devuelve #rrggbb.
    for (const c of Object.values(this.colors)) {
      if (this.rgb[c]) continue;
      this.ctx.fillStyle = '#000';
      this.ctx.fillStyle = c;
      const hex = String(this.ctx.fillStyle);
      const m = /^#([0-9a-f]{6})$/i.exec(hex);
      this.rgb[c] = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as [number, number, number] : [119, 43, 252];
    }
  }

  private loop = (): void => {
    cancelAnimationFrame(this.frame);
    if (!this.visible || document.hidden || prefersReducedMotion()) return;
    this.frame = requestAnimationFrame((t) => {
      this.draw(t);
      this.loop();
    });
  };

  private project(d: Dot, cx: number, cy: number, R: number) {
    const cosY = Math.cos(this.rotY), sinY = Math.sin(this.rotY);
    const cosX = Math.cos(this.tiltX), sinX = Math.sin(this.tiltX);
    const x1 = d.x * cosY - d.z * sinY;
    const z1 = d.x * sinY + d.z * cosY;
    const y2 = d.y * cosX - z1 * sinX;
    const z2 = d.y * sinX + z1 * cosX;
    const p = 2.6 / (2.6 + z2);
    return { x: cx + x1 * R * p, y: cy + y2 * R * p, z: z2, p };
  }

  private draw(t: number): void {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    if (++this.colorTick % 30 === 0) this.readColors();

    this.pointer.x += (this.target.x - this.pointer.x) * 0.05;
    this.pointer.y += (this.target.y - this.pointer.y) * 0.05;
    this.rotY = t * 0.00012 + this.pointer.x * 0.9;
    this.tiltX = -0.25 + this.pointer.y * 0.5;

    const wide = w > 900 && !this.centered();
    const cx = wide ? w * 0.73 : w * 0.5;
    const cy = wide ? h * 0.5 : this.centered() ? h * 0.42 : Math.min(h * 0.34, 250);
    const R = wide ? Math.min(w * 0.2, h * 0.36) : this.centered() ? Math.min(w * 0.34, h * 0.3) : Math.min(w * 0.4, 150);

    ctx.clearRect(0, 0, w, h);

    // Halo detrás de la esfera.
    const halo = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.5);
    halo.addColorStop(0, this.mix(this.colors.brand, 0.35));
    halo.addColorStop(0.6, this.mix(this.colors.accent, 0.08));
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    const pts = this.dots.map((d) => ({ d, ...this.project(d, cx, cy, R) }));

    // Hilos entre vecinos cercanos en pantalla: la red del equipo.
    ctx.lineWidth = 0.6;
    for (let i = 0; i < pts.length; i += 2) {
      const a = pts[i];
      if (a.z > 0.4) continue;
      for (let j = i + 1; j < Math.min(pts.length, i + 14); j++) {
        const b = pts[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < R * 0.22) {
          ctx.strokeStyle = this.mix(this.colors.brand, (1 - dist / (R * 0.22)) * 0.35 * (1 - (a.z + 1) / 2.4));
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Haces de reconocimiento entre personas destacadas.
    if (t - this.lastBeam > 900 && this.beams.length < 5) {
      this.lastBeam = t;
      const labeled = pts.map((p, i) => (p.d.label ? i : -1)).filter((i) => i >= 0);
      const a = labeled[Math.floor(Math.random() * labeled.length)];
      let b = labeled[Math.floor(Math.random() * labeled.length)];
      if (a === b) b = labeled[(labeled.indexOf(a) + 3) % labeled.length];
      this.beams.push({ a, b, t: 0, speed: 0.006 + Math.random() * 0.006 });
    }
    this.beams = this.beams.filter((bm) => (bm.t += bm.speed) < 1);
    for (const bm of this.beams) {
      const A = pts[bm.a], B = pts[bm.b];
      const mx = (A.x + B.x) / 2 + (cy - (A.y + B.y) / 2) * 0.35;
      const my = (A.y + B.y) / 2 - R * 0.35;
      const grad = ctx.createLinearGradient(A.x, A.y, B.x, B.y);
      grad.addColorStop(0, this.mix(this.colors.accent, 0));
      grad.addColorStop(Math.max(0, bm.t - 0.15), this.mix(this.colors.accent, 0));
      grad.addColorStop(bm.t, 'rgba(255,255,255,0.95)');
      grad.addColorStop(Math.min(1, bm.t + 0.02), this.mix(this.colors.brand, 0));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.quadraticCurveTo(mx, my, B.x, B.y);
      ctx.stroke();
      // Chispa en la cabeza del haz.
      const u = bm.t, iu = 1 - u;
      const hx = iu * iu * A.x + 2 * iu * u * mx + u * u * B.x;
      const hy = iu * iu * A.y + 2 * iu * u * my + u * u * B.y;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(hx, hy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Puntos ordenados de atrás hacia adelante.
    pts.sort((a, b) => b.z - a.z);
    for (const p of pts) {
      const depth = (1 - p.z) / 2; // 0 atrás · 1 adelante
      if (p.d.label) {
        const r = 11 * p.p + 4;
        ctx.fillStyle = this.mix(p.d.hue > 0.5 ? this.colors.brand : this.colors.accent, 0.35 + depth * 0.65);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.25 + depth * 0.6})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (depth > 0.55) {
          ctx.fillStyle = `rgba(255,255,255,${depth})`;
          ctx.font = `700 ${Math.round(r * 0.8)}px 'Plus Jakarta Sans', system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.d.label, p.x, p.y + 0.5);
        }
      } else {
        ctx.fillStyle = depth > 0.6 ? `rgba(255,255,255,${0.35 + depth * 0.5})` : this.mix(this.colors.brand, 0.25 + depth * 0.6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.8 + depth * 2 * p.p, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Color de marca con opacidad. */
  private mix(color: string, alpha: number): string {
    const [r, g, b] = this.rgb[color] ?? [119, 43, 252];
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }
}
