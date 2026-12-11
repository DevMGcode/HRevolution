import { Injectable, Injector, PendingTasks, inject } from '@angular/core';
import type { MatSnackBar } from '@angular/material/snack-bar';
import { haptic } from '../motion/motion';

export interface Toast {
  message: string;
  tone: 'success' | 'info' | 'danger';
  action?: { label: string; run: () => void };
}

/**
 * Avisos de la app sobre MatSnackBar de Angular Material.
 * MatSnackBar se carga bajo demanda (import dinámico) para no sumar su peso
 * a la carga inicial: el primer aviso lo trae y los siguientes lo reutilizan.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly injector = inject(Injector);
  private readonly pending = inject(PendingTasks);
  private snack?: Promise<MatSnackBar>;

  show(message: string, tone: Toast['tone'] = 'success', action?: Toast['action']): void {
    haptic(tone === 'danger' ? [20, 40, 20] : 10);
    // La tarea pendiente hace que la app (y las pruebas) esperen al aviso.
    const done = this.pending.add();
    void this.snackBar().then((snack) => {
      const ref = snack.open(message, action?.label, {
        duration: action ? 6000 : 3500,
        panelClass: ['hr-snack', `hr-snack-${tone}`],
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
        politeness: tone === 'danger' ? 'assertive' : 'polite',
      });
      if (action) ref.onAction().subscribe(() => action.run());
    }).catch(() => undefined).finally(done);
  }

  private snackBar(): Promise<MatSnackBar> {
    this.snack ??= import('@angular/material/snack-bar').then((m) => this.injector.get(m.MatSnackBar));
    return this.snack;
  }
}
