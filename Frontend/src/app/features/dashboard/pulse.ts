import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Insights } from '../../core/data/insights';
import { CountUp } from '../../shared/ui/count-up';
import { haptic, prefersReducedMotion } from '../../shared/motion/motion';

interface Spark {
  a: number;
  r: number;
  speed: number;
  size: number;
  life: number;
  burst?: { vx: number; vy: number; x: number; y: number };
}

const MOOD_COPY: Record<string, string> = {
  radiante: 'El equipo está radiante: mucha energía y todo al día.',
  'en forma': 'Buen ritmo. Un par de detalles y quedan radiantes.',
  estable: 'Estable. Un empujón de reconocimiento le vendría bien.',
  tenso: 'Hay tensión: revisa pendientes y ausencias.',
};

/**
 * Pulso de la organización: una esfera de energía que respira según la salud
 * del equipo. Más kudos = más chispas doradas y movimiento; más ausentismo y
 * pendientes = forma más agitada y tonos cálidos. Se puede tocar.
 */
@Component({
  selector: 'hr-pulse',
  imports: [RouterLink, CountUp],
  template: `
    <section class="pulse" #host (pointermove)="point($event)" (pointerleave)="unpoint()">
      <div class="copy">
        <span class="eyebrow">Pulso del equipo · en vivo</span>
        <h2>
          Hoy el equipo está <em [attr.data-mood]="p().mood">{{ p().mood }}</em>
        </h2>
        <p>{{ moodCopy() }}</p>
        <div class="ctas">
          <a class="btn primary" routerLink="/app/tu-ano"><span aria-hidden="true">✨</span> Ver tu año</a>
          <a class="btn glass-btn" routerLink="/app/oficina"><span aria-hidden="true">🏢</span> Entrar a la oficina</a>
        </div>
      </div>

      <div class="orb-wrap">
        <canvas #canvas (pointerdown)="tap($event)" aria-hidden="true"></canvas>
        <div class="score" aria-live="polite">
          <strong [hrCountUp]="p().score"></strong>
          <small>salud del equipo</small>
        </div>
      </div>

      <ul class="signals">
        @for (s of p().signals; track s.id; let i = $index) {
          <li [style.--i]="i">
            <a [routerLink]="s.route" [attr.data-tone]="s.tone">
              <i></i>
              <span>{{ s.label }}</span>
              <b>{{ s.value }}</b>
            </a>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
    .pulse {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(260px, 420px) minmax(180px, 240px);
      align-items: center;
      gap: 12px 24px;
      padding: 28px 32px;
      border-radius: var(--radius-lg);
      overflow: hidden;
      color: #fff;
      background:
        radial-gradient(700px 380px at 55% 50%, color-mix(in oklch, var(--brand) 38%, transparent), transparent 70%),
        radial-gradient(500px 300px at 100% 0%, color-mix(in oklch, var(--accent) 22%, transparent), transparent 70%),
        #0a0818;
      border: 1px solid rgb(255 255 255 / 0.08);
      box-shadow: 0 30px 80px -40px color-mix(in oklch, var(--brand) 70%, transparent);
      isolation: isolate;
    }
    .pulse::before {
      content: '';
      position: absolute;
      inset: 0;
      background-image: radial-gradient(rgb(255 255 255 / 0.5) 1px, transparent 1px);
      background-size: 28px 28px;
      mask-image: radial-gradient(circle at 55% 50%, #000, transparent 70%);
      opacity: 0.12;
      z-index: -1;
    }
    .eyebrow {
      color: color-mix(in oklch, var(--brand) 40%, white);
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .eyebrow::before {
      content: '';
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #34d399;
      box-shadow: 0 0 0 0 #34d399;
      animation: live 1.8s infinite;
    }
    @keyframes live {
      70% {
        box-shadow: 0 0 0 10px transparent;
      }
    }
    h2 {
      font-size: clamp(26px, 3vw, 40px);
      line-height: 1.05;
      margin: 10px 0 10px;
      letter-spacing: -0.02em;
    }
    em {
      font-style: normal;
      background: linear-gradient(90deg, #fde68a, #f472b6, #a78bfa);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      background-size: 200% 100%;
      animation: shimmer 4s linear infinite;
    }
    em[data-mood='tenso'] {
      background-image: linear-gradient(90deg, #fdba74, #fb7185, #fdba74);
    }
    @keyframes shimmer {
      to {
        background-position: -200% 0;
      }
    }
    p {
      color: rgb(255 255 255 / 0.72);
      max-width: 42ch;
      margin: 0;
    }
    .ctas {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 20px;
    }
    .glass-btn {
      background: rgb(255 255 255 / 0.08);
      border-color: rgb(255 255 255 / 0.16);
      color: #fff;
      backdrop-filter: blur(8px);
    }
    .glass-btn:hover {
      background: rgb(255 255 255 / 0.16);
    }
    .orb-wrap {
      position: relative;
      aspect-ratio: 1;
      width: 100%;
      max-width: 420px;
      justify-self: center;
    }
    canvas {
      position: absolute;
      inset: -14%;
      width: 128%;
      height: 128%;
      cursor: pointer;
      touch-action: manipulation;
    }
    .score {
      position: absolute;
      inset: 0;
      display: grid;
      place-content: center;
      text-align: center;
      pointer-events: none;
      text-shadow: 0 4px 24px rgb(0 0 0 / 0.45);
    }
    .score strong {
      font-family: var(--font-display);
      font-size: clamp(54px, 7vw, 86px);
      line-height: 1;
      font-weight: 800;
      letter-spacing: -0.04em;
    }
    .score small {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: rgb(255 255 255 / 0.8);
    }
    .signals {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    .signals li {
      animation: sig-in 600ms var(--ease-out) both;
      animation-delay: calc(var(--i) * 90ms + 300ms);
    }
    @keyframes sig-in {
      from {
        opacity: 0;
        transform: translateX(24px);
      }
    }
    .signals a {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 14px;
      background: rgb(255 255 255 / 0.06);
      border: 1px solid rgb(255 255 255 / 0.1);
      color: #fff;
      backdrop-filter: blur(8px);
      transition:
        transform 0.25s var(--ease-out),
        background-color 0.2s ease;
    }
    .signals a:hover {
      transform: translateX(-4px);
      background: rgb(255 255 255 / 0.12);
    }
    .signals i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #34d399;
      box-shadow: 0 0 12px currentColor;
      color: #34d399;
    }
    [data-tone='warn'] i {
      background: #fbbf24;
      color: #fbbf24;
    }
    [data-tone='bad'] i {
      background: #fb7185;
      color: #fb7185;
    }
    .signals span {
      font-size: 13px;
      color: rgb(255 255 255 / 0.78);
    }
    .signals b {
      font-family: var(--font-display);
      font-size: 16px;
    }
    @media (max-width: 1180px) {
      .pulse {
        grid-template-columns: minmax(0, 1fr) minmax(220px, 320px);
      }
      .signals {
        grid-column: 1 / -1;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      }
    }
    @media (max-width: 720px) {
      .pulse {
        grid-template-columns: 1fr;
        padding: 22px 18px;
        text-align: center;
      }
      p {
        margin-inline: auto;
      }
      .ctas {
        justify-content: center;
      }
      .orb-wrap {
        max-width: 280px;
        order: -1;
      }
      .signals {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        text-align: left;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PulseOrb {
  private readonly insights = inject(Insights);
  protected readonly p = this.insights.pulse;
  protected readonly moodCopy = computed(() => MOOD_COPY[this.p().mood]);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly destroyRef = inject(DestroyRef);
  private ctx!: CanvasRenderingContext2D;
  private size = 0;
  private dpr = 1;
  private raf = 0;
  private t = 0;
  private visible = true;
  private sparks: Spark[] = [];
  private waves: { r: number; a: number }[] = [];
  private look = { x: 0, y: 0, tx: 0, ty: 0 };
  private excite = 0;
  private readonly still = prefersReducedMotion();
  private colors = { a: '#8b5cf6', b: '#22d3ee', hot: '#fb923c' };

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvasRef().nativeElement;
      this.ctx = canvas.getContext('2d')!;
      const css = getComputedStyle(canvas);
      this.colors.a = this.hex(css.getPropertyValue('--brand').trim() || '#8b5cf6');
      this.colors.b = this.hex(css.getPropertyValue('--accent').trim() || '#22d3ee');
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(canvas);
      const io = new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible) this.loop();
      });
      io.observe(canvas);
      this.destroyRef.onDestroy(() => {
        ro.disconnect();
        io.disconnect();
        cancelAnimationFrame(this.raf);
      });
      this.resize();
      this.seed();
      this.loop();
    });
  }

  private hex(color: string): string {
    if (/^#[0-9a-f]{6}$/i.test(color)) return color;
    const c = document.createElement('canvas').getContext('2d')!;
    c.fillStyle = color;
    const v = c.fillStyle as string;
    return /^#[0-9a-f]{6}$/i.test(v) ? v : '#8b5cf6';
  }

  private seed(): void {
    const n = Math.round(18 + this.p().energy * 50);
    this.sparks = Array.from({ length: n }, () => ({
      a: Math.random() * Math.PI * 2,
      r: 0.55 + Math.random() * 0.45,
      speed: (0.15 + Math.random() * 0.5) * (Math.random() < 0.5 ? -1 : 1),
      size: 0.6 + Math.random() * 1.8,
      life: 1,
    }));
  }

  private resize(): void {
    const canvas = this.canvasRef().nativeElement;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = canvas.clientWidth;
    canvas.width = canvas.height = Math.round(this.size * this.dpr);
    if (this.still) this.draw();
  }

  protected point(e: PointerEvent): void {
    const r = this.canvasRef().nativeElement.getBoundingClientRect();
    this.look.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    this.look.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
  }

  protected unpoint(): void {
    this.look.tx = this.look.ty = 0;
  }

  protected tap(e: PointerEvent): void {
    haptic([10, 30, 10]);
    this.excite = 1;
    this.waves.push({ r: 0.32, a: 1 });
    const r = this.canvasRef().nativeElement.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.004 + Math.random() * 0.012;
      this.sparks.push({ a, r: 0, speed: 0, size: 1 + Math.random() * 2, life: 1, burst: { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v } });
    }
    if (this.still) this.draw();
  }

  private loop(): void {
    if (this.raf || !this.ctx) return;
    if (this.still) {
      this.draw();
      return;
    }
    const step = () => {
      this.raf = 0;
      if (!this.visible) return;
      this.draw();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private draw(): void {
    const ctx = this.ctx;
    const S = this.size;
    if (!S) return;
    const { energy, tension } = this.p();
    const speed = 0.6 + energy * 1.2 + tension * 0.8 + this.excite * 2;
    this.t += (1 / 60) * speed;
    this.excite *= 0.96;
    const t = this.t;
    const L = this.look;
    L.x += (L.tx - L.x) * 0.06;
    L.y += (L.ty - L.y) * 0.06;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    const cx = S / 2 + L.x * S * 0.03;
    const cy = S / 2 + L.y * S * 0.03;
    const R = S * 0.27 * (1 + Math.sin(t * 1.6) * 0.025 + this.excite * 0.06);
    const warm = tension;

    // Halo exterior.
    const halo = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.9);
    halo.addColorStop(0, this.colors.a + '66');
    halo.addColorStop(0.5, (warm > 0.45 ? this.colors.hot : this.colors.b) + '22');
    halo.addColorStop(1, '#00000000');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, S, S);

    // Capas orgánicas de la esfera.
    ctx.globalCompositeOperation = 'lighter';
    const layers = [
      { c: this.colors.a, amp: 0.07, f: 3, ph: 0, alpha: 0.85, s: 1 },
      { c: warm > 0.45 ? this.colors.hot : this.colors.b, amp: 0.09, f: 4, ph: 2, alpha: 0.55, s: 0.92 },
      { c: energy > 0.5 ? '#fbbf24' : '#f472b6', amp: 0.11, f: 5, ph: 4, alpha: 0.4, s: 0.84 },
    ];
    for (const ly of layers) {
      const amp = ly.amp * (0.6 + tension * 0.9 + this.excite * 0.8);
      ctx.beginPath();
      const N = 90;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const n =
          Math.sin(a * ly.f + t * 1.3 + ly.ph) * 0.5 +
          Math.sin(a * (ly.f + 2) - t * 0.9 + ly.ph * 1.7) * 0.3 +
          Math.sin(a * 2 + t * 0.5) * 0.2;
        const rr = R * ly.s * (1 + amp * n);
        const x = cx + Math.cos(a) * rr + L.x * R * 0.06 * ly.s;
        const y = cy + Math.sin(a) * rr + L.y * R * 0.06 * ly.s;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.05, cx, cy, R * 1.15);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, ly.c);
      g.addColorStop(1, ly.c + '00');
      ctx.globalAlpha = ly.alpha;
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ondas al tocar.
    for (const w of this.waves) {
      w.r += 0.012;
      w.a *= 0.95;
      ctx.strokeStyle = `rgba(255,255,255,${w.a * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, w.r * S, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.waves = this.waves.filter((w) => w.a > 0.02);

    // Chispas en órbita (energía = kudos) y estallidos al tocar.
    for (const s of this.sparks) {
      let x: number;
      let y: number;
      if (s.burst) {
        s.burst.x += s.burst.vx;
        s.burst.y += s.burst.vy;
        s.burst.vx *= 0.97;
        s.burst.vy *= 0.97;
        s.life -= 0.018;
        x = s.burst.x * S;
        y = s.burst.y * S;
      } else {
        s.a += s.speed * 0.012 * speed;
        const wob = Math.sin(t * 2 + s.a * 3) * 0.04;
        const rr = R * (1.25 + s.r * 0.7 + wob);
        x = cx + Math.cos(s.a) * rr;
        y = cy + Math.sin(s.a) * rr * 0.62;
      }
      const behind = !s.burst && Math.sin(s.a) < 0;
      ctx.globalAlpha = Math.max(0, s.life) * (behind ? 0.35 : 0.95);
      ctx.fillStyle = s.burst ? '#ffffff' : '#fde68a';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    this.sparks = this.sparks.filter((s) => s.life > 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
