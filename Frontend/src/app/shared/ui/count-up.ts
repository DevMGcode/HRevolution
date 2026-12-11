import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { prefersReducedMotion } from '../motion/motion';

/**
 * Anima un número desde su valor anterior hasta el nuevo (easeOutExpo).
 * Uso: <b [hrCountUp]="total()"></b>
 */
@Directive({ selector: '[hrCountUp]' })
export class CountUp {
  readonly hrCountUp = input.required<number>();
  /** Decimales a mostrar. */
  readonly decimals = input(0);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private current = 0;
  private frame = 0;

  constructor() {
    effect(() => this.animate(this.hrCountUp() ?? 0, this.decimals()));
  }

  private animate(to: number, decimals: number): void {
    cancelAnimationFrame(this.frame);
    const from = this.current;
    const format = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
    if (prefersReducedMotion() || from === to) {
      this.current = to;
      this.el.textContent = format(to);
      return;
    }
    const start = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      this.current = from + (to - from) * eased;
      this.el.textContent = format(this.current);
      if (t < 1) this.frame = requestAnimationFrame(tick);
      else this.current = to;
    };
    this.frame = requestAnimationFrame(tick);
  }
}
