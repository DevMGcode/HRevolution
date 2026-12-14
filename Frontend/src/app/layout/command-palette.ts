import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { HrStore } from '../core/data/hr-store';
import { Access } from '../core/auth/access';
import { fullName } from '../core/data/models';
import { TenantService } from '../core/tenant/tenant.service';
import { Avatar } from '../shared/ui/avatar';
import { Icon } from '../shared/ui/icon';

interface Command {
  id: string;
  label: string;
  hint: string;
  icon?: string;
  person?: string;
  group: string;
  run: () => void;
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Paleta de comandos (Ctrl/⌘ + K): navegar, buscar personas y ejecutar acciones. */
@Component({
  selector: 'hr-command-palette',
  imports: [Icon, Avatar],
  template: `
    <dialog #dialog class="palette" (close)="open.set(false)" (click)="onBackdrop($event)">
      <div class="search">
        <hr-icon name="search" />
        <input
          #input
          [value]="query()"
          (input)="query.set(input.value); active.set(0)"
          (keydown)="onKey($event)"
          placeholder="Busca personas, módulos o acciones…"
          aria-label="Buscar"
          role="combobox"
          aria-controls="palette-results"
          [attr.aria-activedescendant]="'cmd-' + active()"
        />
        <kbd>Esc</kbd>
      </div>
      <ul id="palette-results" role="listbox">
        @for (c of results(); track c.id; let i = $index) {
          @if (i === 0 || results()[i - 1].group !== c.group) {
            <li class="group" role="presentation">{{ c.group }}</li>
          }
          <li
            [id]="'cmd-' + i"
            role="option"
            [attr.aria-selected]="i === active()"
            [class.active]="i === active()"
            (mouseenter)="active.set(i)"
            (click)="execute(c)"
          >
            @if (c.person) {
              <hr-avatar [name]="c.person" [size]="28" />
            } @else {
              <span class="ico"><hr-icon [name]="c.icon ?? 'arrow-right'" [size]="16" /></span>
            }
            <span class="label">{{ c.label }}</span>
            <span class="hint">{{ c.hint }}</span>
          </li>
        } @empty {
          <li class="none">Sin resultados para “{{ query() }}”.</li>
        }
      </ul>
      <footer><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span></footer>
    </dialog>
  `,
  styleUrl: './command-palette.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandPalette {
  private readonly router = inject(Router);
  private readonly tenant = inject(TenantService);
  private readonly store = inject(HrStore);
  private readonly access = inject(Access);

  readonly open = model(false);
  protected readonly query = signal('');
  protected readonly active = signal(0);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  private readonly commands = computed<Command[]>(() => {
    const go = (url: string) => () => this.router.navigateByUrl(url);
    const terms = this.tenant.terms();
    const nav: Command[] = [
      { id: 'home', label: 'Inicio', hint: 'Ir', icon: 'home', group: 'Navegar', run: go('/app') },
      ...this.tenant.enabledModules().filter((m) => this.access.canSeeModule(m.id)).map((m) => ({
        id: m.id,
        label: m.id === 'people' ? terms.employees : m.id === 'recognition' ? terms.kudos : m.name,
        hint: 'Ir',
        icon: m.icon,
        group: 'Navegar',
        run: go(m.available ? m.route : `/app/modulos/${m.id}`),
      })),
      { id: 'settings', label: 'Configuración de la empresa', hint: 'Ir', icon: 'settings', group: 'Navegar', run: go('/app/configuracion') },
    ];
    const actions: Command[] = [
      { id: 'theme', label: 'Cambiar tema claro / oscuro', hint: 'Acción', icon: 'moon', group: 'Acciones', run: () => this.tenant.cycleTheme() },
      ...(this.access.isAdmin()
        ? [{ id: 'brand', label: 'Personalizar marca y colores', hint: 'Acción', icon: 'palette', group: 'Acciones', run: go('/app/configuracion') }]
        : []),
      { id: 'new-org', label: 'Crear otro espacio de trabajo', hint: 'Acción', icon: 'building', group: 'Acciones', run: go('/crear') },
    ];
    if (this.tenant.isEnabled('timeoff')) {
      actions.unshift({ id: 'leave', label: 'Solicitar ausencia', hint: 'Acción', icon: 'calendar', group: 'Acciones', run: go('/app/ausencias?nueva=1') });
    }
    if (this.tenant.isEnabled('recognition')) {
      actions.unshift({ id: 'kudos', label: `Dar ${terms.kudos.toLowerCase()}`, hint: 'Acción', icon: 'sparkles', group: 'Acciones', run: go('/app/reconocimientos?nuevo=1') });
    }
    const people: Command[] = this.tenant.isEnabled('people')
      ? this.store.employees.items().map((e) => ({
          id: e.id,
          label: fullName(e),
          hint: e.role,
          person: fullName(e),
          group: terms.employees,
          run: go(`/app/personas/${e.id}`),
        }))
      : [];
    return [...nav, ...actions, ...people];
  });

  protected readonly results = computed(() => {
    const q = normalize(this.query().trim());
    const all = this.commands();
    if (!q) return all.filter((c) => c.group !== this.tenant.terms().employees).slice(0, 12);
    return all.filter((c) => normalize(`${c.label} ${c.hint}`).includes(q)).slice(0, 14);
  });

  constructor() {
    effect(() => {
      const dlg = this.dialog().nativeElement;
      if (this.open() && !dlg.open) {
        this.query.set('');
        this.active.set(0);
        dlg.showModal();
        queueMicrotask(() => this.input().nativeElement.focus());
      } else if (!this.open() && dlg.open) {
        dlg.close();
      }
    });
  }

  protected onKey(event: KeyboardEvent): void {
    const total = this.results().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.update((i) => (i + 1) % Math.max(total, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((i) => (i - 1 + total) % Math.max(total, 1));
    } else if (event.key === 'Enter') {
      const cmd = this.results()[this.active()];
      if (cmd) this.execute(cmd);
    }
  }

  protected execute(cmd: Command): void {
    this.open.set(false);
    cmd.run();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.open.set(false);
  }
}
