import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Brillo que sigue al puntero sobre una tarjeta. Solo escribe dos variables
 * CSS (--mx / --my) dentro de requestAnimationFrame, así que no provoca
 * recálculos de diseño. En pantallas táctiles no hace nada.
 */
@Directive({
  selector: '[hrSpotlight]',
  host: {
    class: 'spotlight',
    '(pointermove)': 'move($event)',
  },
})
export class Spotlight {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private frame = 0;

  protected move(e: PointerEvent): void {
    if (e.pointerType !== 'mouse' || this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const r = this.el.getBoundingClientRect();
      this.el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      this.el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }
}
