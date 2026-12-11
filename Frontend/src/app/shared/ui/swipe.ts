import { Directive, ElementRef, inject, input, output } from '@angular/core';
import { haptic, prefersReducedMotion } from '../motion/motion';

/**
 * Deslizar para decidir (pensado para celular y tablet): a la derecha
 * confirma y a la izquierda rechaza. La fila sigue el dedo, cambia de color
 * según la dirección y, al pasar el umbral, sale "lanzada" de la pantalla.
 * Con mouse no hace nada: los botones siguen disponibles.
 */
@Directive({
  selector: '[hrSwipe]',
  host: {
    class: 'swipe',
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up()',
    '(pointercancel)': 'reset()',
  },
})
export class Swipe {
  readonly hrSwipe = input(true, { transform: (v: boolean | '') => v !== false });
  readonly swipeRight = output<void>();
  readonly swipeLeft = output<void>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private startX = 0;
  private startY = 0;
  private dx = 0;
  private active = false;
  private locked: 'x' | 'y' | null = null;
  private armed = false;

  protected down(e: PointerEvent): void {
    if (!this.hrSwipe() || e.pointerType === 'mouse') return;
    this.active = true;
    this.locked = null;
    this.armed = false;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.dx = 0;
    this.el.style.transition = 'none';
  }

  protected move(e: PointerEvent): void {
    if (!this.active) return;
    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    if (!this.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      this.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (this.locked === 'x') {
        try {
          this.el.setPointerCapture(e.pointerId);
        } catch {
          // Puntero sintético o ya liberado: se sigue sin captura.
        }
      }
    }
    if (this.locked !== 'x') return;
    this.dx = dx;
    const w = this.el.offsetWidth;
    const p = Math.max(-1, Math.min(1, dx / (w * 0.35)));
    this.el.style.setProperty('--swipe', String(p));
    this.el.dataset['dir'] = dx > 0 ? 'right' : 'left';
    this.el.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
    const armed = Math.abs(p) >= 1;
    if (armed !== this.armed) {
      this.armed = armed;
      if (armed) haptic(10);
    }
  }

  protected up(): void {
    if (!this.active) return;
    this.active = false;
    if (this.locked !== 'x' || !this.armed) {
      this.reset();
      return;
    }
    const right = this.dx > 0;
    haptic([12, 30, 18]);
    if (prefersReducedMotion()) {
      this.emit(right);
      return;
    }
    this.el.style.transition = 'transform 260ms cubic-bezier(0.4, 0, 1, 1), opacity 260ms ease';
    this.el.style.transform = `translateX(${right ? 120 : -120}%) rotate(${right ? 8 : -8}deg)`;
    this.el.style.opacity = '0';
    setTimeout(() => this.emit(right), 240);
  }

  private emit(right: boolean): void {
    if (right) this.swipeRight.emit();
    else this.swipeLeft.emit();
    // Si la fila sigue en pantalla (p. ej. se deshizo), vuelve a su sitio.
    requestAnimationFrame(() => this.reset(true));
  }

  protected reset(instant = false): void {
    this.active = false;
    this.el.style.transition = instant ? 'none' : 'transform 380ms cubic-bezier(0.2, 0.9, 0.3, 1.3)';
    this.el.style.transform = '';
    this.el.style.opacity = '';
    this.el.style.setProperty('--swipe', '0');
    delete this.el.dataset['dir'];
  }
}
