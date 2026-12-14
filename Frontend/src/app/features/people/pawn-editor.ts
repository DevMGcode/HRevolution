import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PawnLook } from '../../core/data/models';
import {
  PAWN_ACCENT_COLORS,
  PAWN_HAIR_COLORS,
  PAWN_OPTIONS,
  Pawn,
  defaultFace,
} from '../../shared/ui/pawn';

type Group = keyof typeof PAWN_OPTIONS;
type ColorKey = 'hairColor' | 'hatColor' | 'scarfColor';

/** Tarjeta del perfil para elegir cómo se ve la ficha de la persona en la oficina. */
@Component({
  selector: 'hr-pawn-editor',
  imports: [Pawn],
  template: `
    <div class="editor">
      <div class="preview" [style.--pc]="color()">
        <hr-pawn
          [color]="color()"
          [look]="current()"
          [size]="150"
          [shadow]="true"
          [name]="'Ficha de ' + name()"
        />
      </div>

      <div class="groups">
        @for (g of groups; track g.key) {
          <fieldset>
            <legend>{{ g.label }}</legend>
            <div class="chips">
              @for (o of options[g.key]; track o[0]) {
                <button
                  type="button"
                  [attr.aria-pressed]="current()[g.key] === o[0]"
                  (click)="set(g.key, o[0])"
                >
                  {{ o[1] }}
                </button>
              }
            </div>
            @if (g.color && showColor(g.key)) {
              <div class="swatches" [attr.aria-label]="'Color de ' + g.label.toLowerCase()">
                @for (c of g.palette; track c) {
                  <button
                    type="button"
                    class="sw"
                    [style.background]="c"
                    [attr.aria-pressed]="current()[g.color] === c"
                    [attr.aria-label]="'Color ' + c"
                    (click)="set(g.color, c)"
                  ></button>
                }
              </div>
            }
          </fieldset>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .editor {
      display: grid;
      grid-template-columns: 190px 1fr;
      gap: 18px;
      align-items: start;
    }
    .preview {
      display: grid;
      place-items: center;
      padding: 22px 0 14px;
      border-radius: var(--radius-lg, 16px);
      background: radial-gradient(
        circle at 50% 35%,
        color-mix(in oklch, var(--pc) 22%, var(--surface-sunken, #f4f4f8)),
        var(--surface-sunken, #f4f4f8) 70%
      );
      position: sticky;
      top: 12px;
    }
    .groups {
      display: grid;
      gap: 12px;
      min-width: 0;
    }
    fieldset {
      border: 0;
      padding: 0;
      margin: 0;
      min-width: 0;
    }
    legend {
      padding: 0;
      margin-bottom: 6px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    .chips,
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .swatches {
      margin-top: 8px;
    }
    .chips button {
      padding: 5px 11px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface-strong, transparent);
      color: var(--text);
      font: 600 12.5px/1.2 inherit;
      cursor: pointer;
      transition:
        background 0.15s ease,
        color 0.15s ease;
    }
    .chips button:hover {
      border-color: var(--brand);
    }
    .chips button[aria-pressed='true'] {
      background: var(--brand);
      border-color: var(--brand);
      color: #fff;
    }
    .sw {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid var(--border);
      cursor: pointer;
    }
    .sw[aria-pressed='true'] {
      outline: 2px solid var(--brand);
      outline-offset: 2px;
    }
    @container (max-width: 520px) {
      .editor {
        grid-template-columns: 1fr;
      }
      .preview {
        position: static;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PawnEditor {
  /** Persona (para la expresión por defecto y el texto accesible). */
  readonly personId = input.required<string>();
  readonly name = input('');
  readonly color = input('#8b5cf6');
  readonly look = input<PawnLook | undefined>();
  readonly lookChange = output<PawnLook>();

  protected readonly options = PAWN_OPTIONS;
  protected readonly groups: { key: Group; label: string; color?: ColorKey; palette?: string[] }[] =
    [
      { key: 'face', label: 'Expresión' },
      { key: 'hair', label: 'Peinado', color: 'hairColor', palette: PAWN_HAIR_COLORS },
      { key: 'glasses', label: 'Gafas' },
      { key: 'hat', label: 'Gorro', color: 'hatColor', palette: PAWN_ACCENT_COLORS },
      { key: 'scarf', label: 'Bufanda', color: 'scarfColor', palette: PAWN_ACCENT_COLORS },
    ];

  protected readonly current = computed<Required<PawnLook>>(() => ({
    face: defaultFace(this.personId()),
    hair: 'ninguno',
    hairColor: PAWN_HAIR_COLORS[0],
    glasses: 'ninguna',
    hat: 'ninguno',
    hatColor: PAWN_ACCENT_COLORS[0],
    scarf: 'ninguna',
    scarfColor: PAWN_ACCENT_COLORS[1],
    ...this.look(),
  }));

  protected showColor(key: Group): boolean {
    const v = this.current()[key];
    return v !== 'ninguno' && v !== 'ninguna';
  }

  protected set(key: keyof PawnLook, value: string): void {
    this.lookChange.emit({ ...this.current(), [key]: value });
  }
}
