import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PawnFace, PawnLook } from '../../core/data/models';

export type { PawnLook } from '../../core/data/models';

/** Opciones con su nombre visible, en el orden en que se muestran al personalizar. */
export const PAWN_OPTIONS = {
  face: [
    ['sonriente', 'Sonriente'],
    ['feliz', 'Muy feliz'],
    ['guino', 'Guiño'],
    ['tranquila', 'Tranquila'],
    ['sorpresa', 'Sorpresa'],
  ],
  hair: [
    ['ninguno', 'Ninguno'],
    ['flequillo', 'Flequillo'],
    ['mono', 'Moño'],
    ['rizos', 'Rizos'],
  ],
  glasses: [
    ['ninguna', 'Sin gafas'],
    ['redondas', 'Redondas'],
    ['cuadradas', 'Cuadradas'],
    ['sol', 'De sol'],
  ],
  hat: [
    ['ninguno', 'Sin gorro'],
    ['lana', 'Gorro de lana'],
    ['gorra', 'Gorra'],
    ['boina', 'Boina'],
    ['lazo', 'Lazo'],
    ['audifonos', 'Audífonos'],
  ],
  scarf: [
    ['ninguna', 'Sin bufanda'],
    ['lisa', 'Lisa'],
    ['rayas', 'De rayas'],
  ],
} as const;

export const PAWN_HAIR_COLORS = ['#2a1b14', '#5a3a24', '#a0652f', '#e3b25b', '#9aa0a8', '#c2410c'];
export const PAWN_ACCENT_COLORS = [
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#10b981',
  '#f8fafc',
  '#1f2937',
];

/** Colores de las áreas en la oficina (el orden importa: cada área toma uno). */
export const AREA_COLORS = [
  '#8b5cf6',
  '#06b6d4',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#ec4899',
  '#84cc16',
];

/** Color del área: las áreas se ordenan alfabéticamente y toman los colores en orden. */
export function areaColor(allAreas: Iterable<string>, area: string): string {
  const sorted = [...new Set(allAreas)].sort();
  const i = Math.max(0, sorted.indexOf(area));
  return AREA_COLORS[i % AREA_COLORS.length];
}

/** Expresión por defecto, estable para cada persona, para que la oficina no se vea idéntica. */
export function defaultFace(seed: string): PawnFace {
  const faces: PawnFace[] = ['sonriente', 'feliz', 'tranquila', 'sonriente', 'guino'];
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return faces[h % faces.length];
}

function mix(a: string, b: string, t: number): string {
  const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const A = hex(a);
  const B = hex(b);
  return (
    '#' +
    A.map((v, i) =>
      Math.round(v + (B[i] - v) * t)
        .toString(16)
        .padStart(2, '0'),
    ).join('')
  );
}

const RIZOS = [
  [24, 34, 8],
  [31, 24, 9],
  [42, 18, 9.5],
  [55, 17, 9.5],
  [67, 22, 9],
  [75, 32, 8],
  [37, 30, 6],
  [62, 29, 6],
] as const;

/**
 * Ficha kawaii de la oficina: cabeza redonda y cuerpo del color del área, con
 * carita y accesorios que cada persona elige. Es SVG puro, sin degradados ni
 * filtros con id, para que muchas fichas en pantalla no se pisen entre sí.
 */
@Component({
  selector: 'hr-pawn',
  template: `
    <svg viewBox="0 -12 100 128" aria-hidden="true">
      @if (shadow()) {
        <ellipse cx="50" cy="113" rx="26" ry="4" fill="#000" opacity=".22" />
      }

      <!-- cuerpo -->
      <path
        d="M24 112 V90 C24 77 35 68 50 68 C65 68 76 77 76 90 V105 Q76 112 69 112 H31 Q24 112 24 105Z"
        [attr.fill]="color()"
      />
      <path d="M24 96 H76 V105 Q76 112 69 112 H31 Q24 112 24 105Z" fill="#000" opacity=".16" />
      <path
        d="M30 84 C33 76 41 72 50 72"
        stroke="#fff"
        stroke-width="3"
        opacity=".25"
        fill="none"
        stroke-linecap="round"
      />

      <!-- bufanda -->
      @if (look().scarf === 'lisa' || look().scarf === 'rayas') {
        <path
          d="M65 79 L64.5 101"
          [attr.stroke]="scarfDark()"
          stroke-width="10"
          stroke-linecap="round"
        />
        <path
          d="M26 74.5 Q50 86 74 74.5"
          [attr.stroke]="scarfColor()"
          stroke-width="9"
          fill="none"
          stroke-linecap="round"
        />
        @if (look().scarf === 'rayas') {
          <path
            d="M65 79 L64.5 101"
            stroke="#fff"
            stroke-width="10"
            stroke-dasharray="3.5 3.5"
            opacity=".85"
          />
          <path
            d="M26 74.5 Q50 86 74 74.5"
            stroke="#fff"
            stroke-width="9"
            fill="none"
            stroke-dasharray="4 4"
            opacity=".85"
          />
        } @else {
          <path
            d="M31 77 Q50 84 69 77"
            stroke="#fff"
            stroke-width="1.8"
            opacity=".3"
            fill="none"
            stroke-linecap="round"
          />
        }
      }

      <!-- cabeza -->
      <circle cx="50" cy="44" r="30" [attr.fill]="color()" stroke="#fff" stroke-width="3.5" />
      <path d="M78 50 A28.2 28.2 0 0 1 28 64 A30 26 0 0 0 78 50Z" fill="#000" opacity=".12" />
      <ellipse
        cx="39"
        cy="29"
        rx="13"
        ry="8"
        fill="#fff"
        opacity=".28"
        transform="rotate(-22 39 29)"
      />
      <ellipse cx="32" cy="57" rx="5.2" ry="3.2" fill="#ff6f9c" opacity=".5" />
      <ellipse cx="68" cy="57" rx="5.2" ry="3.2" fill="#ff6f9c" opacity=".5" />

      <!-- cara -->
      @switch (face()) {
        @case ('feliz') {
          <path
            d="M34.5 49.5 Q39 43.5 43.5 49.5 M56.5 49.5 Q61 43.5 65.5 49.5"
            [attr.stroke]="ink"
            stroke-width="2.6"
            fill="none"
            stroke-linecap="round"
          />
          <path
            d="M44.5 55 Q50 55.5 55.5 55 Q55 62.5 50 62.5 Q45 62.5 44.5 55Z"
            [attr.fill]="ink"
          />
          <path d="M47 60.6 Q50 58.6 53 60.6 Q50 62.4 47 60.6Z" fill="#ff7a90" />
        }
        @case ('guino') {
          <ellipse cx="39" cy="48" rx="4.3" ry="5.4" [attr.fill]="ink" />
          <circle cx="40.4" cy="46" r="1.7" fill="#fff" />
          <path
            d="M56.5 49.5 Q61 43.5 65.5 49.5"
            [attr.stroke]="ink"
            stroke-width="2.6"
            fill="none"
            stroke-linecap="round"
          />
          <path
            d="M45 56.5 Q50 61.5 55 56.5"
            [attr.stroke]="ink"
            stroke-width="2.3"
            fill="none"
            stroke-linecap="round"
          />
          <path d="M50 59.5 q2.6 0 2.6 2.4 q-2.6 1.4 -2.6 -2.4Z" fill="#ff7a90" />
        }
        @case ('tranquila') {
          <circle cx="39" cy="49" r="3" [attr.fill]="ink" />
          <circle cx="61" cy="49" r="3" [attr.fill]="ink" />
          <circle cx="40" cy="48" r="1" fill="#fff" />
          <circle cx="62" cy="48" r="1" fill="#fff" />
          <path
            d="M45 56 q2.5 3 5 0 q2.5 3 5 0"
            [attr.stroke]="ink"
            stroke-width="2.1"
            fill="none"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        }
        @case ('sorpresa') {
          <ellipse cx="39" cy="47.5" rx="4.3" ry="5.4" [attr.fill]="ink" />
          <ellipse cx="61" cy="47.5" rx="4.3" ry="5.4" [attr.fill]="ink" />
          <circle cx="40.4" cy="45.5" r="1.7" fill="#fff" />
          <circle cx="62.4" cy="45.5" r="1.7" fill="#fff" />
          <ellipse cx="50" cy="58.5" rx="3" ry="3.6" [attr.fill]="ink" />
        }
        @default {
          <ellipse cx="39" cy="48" rx="4.3" ry="5.4" [attr.fill]="ink" />
          <ellipse cx="61" cy="48" rx="4.3" ry="5.4" [attr.fill]="ink" />
          <circle cx="40.4" cy="46" r="1.7" fill="#fff" />
          <circle cx="62.4" cy="46" r="1.7" fill="#fff" />
          <circle cx="37.7" cy="49.8" r=".8" fill="#fff" />
          <circle cx="59.7" cy="49.8" r=".8" fill="#fff" />
          <path
            d="M45 56.5 Q50 61.5 55 56.5"
            [attr.stroke]="ink"
            stroke-width="2.3"
            fill="none"
            stroke-linecap="round"
          />
        }
      }

      <!-- peinado -->
      @switch (hair()) {
        @case ('flequillo') {
          <path
            d="M21 42 C19 22 34 15 50 15 C67 15 81 22 79 42 C74 34 70 30 66 29 C64 34 58 36 54 33 C50 36 42 37 38 31 C33 33 26 36 21 42Z"
            [attr.fill]="hairColor()"
          />
          <path
            d="M33 22 C40 18 48 18 54 19"
            stroke="#fff"
            stroke-width="2"
            stroke-linecap="round"
            opacity=".3"
            fill="none"
          />
        }
        @case ('mono') {
          <circle cx="50" cy="14" r="10" [attr.fill]="hairColor()" />
          <path
            d="M44 10 a7 7 0 0 1 10 -1"
            stroke="#fff"
            stroke-width="2"
            fill="none"
            opacity=".3"
            stroke-linecap="round"
          />
          <path
            d="M23 38 C24 24 36 17 50 17 C64 17 76 24 77 38 C70 29 60 25 50 25 C40 25 30 29 23 38Z"
            [attr.fill]="hairColor()"
          />
        }
        @case ('rizos') {
          @for (r of rizos; track $index) {
            <circle [attr.cx]="r[0]" [attr.cy]="r[1]" [attr.r]="r[2]" [attr.fill]="hairColor()" />
          }
          <path
            d="M28 22 a5 5 0 0 1 6 -3 M51 13 a5 5 0 0 1 7 -1 M70 18 a4 4 0 0 1 5 2"
            stroke="#fff"
            stroke-width="1.6"
            fill="none"
            opacity=".3"
            stroke-linecap="round"
          />
        }
      }

      <!-- gafas -->
      @switch (glasses()) {
        @case ('redondas') {
          <circle
            cx="39"
            cy="48"
            r="8.6"
            fill="#fff"
            fill-opacity=".22"
            [attr.stroke]="ink"
            stroke-width="2.2"
          />
          <circle
            cx="61"
            cy="48"
            r="8.6"
            fill="#fff"
            fill-opacity=".22"
            [attr.stroke]="ink"
            stroke-width="2.2"
          />
          <path
            d="M47.6 47 Q50 45 52.4 47 M30.5 46 L21 44 M69.5 46 L79 44"
            [attr.stroke]="ink"
            stroke-width="2"
            fill="none"
            stroke-linecap="round"
          />
        }
        @case ('cuadradas') {
          <rect
            x="30"
            y="41.5"
            width="18"
            height="13"
            rx="3.5"
            fill="#fff"
            fill-opacity=".22"
            [attr.stroke]="ink"
            stroke-width="2.2"
          />
          <rect
            x="52"
            y="41.5"
            width="18"
            height="13"
            rx="3.5"
            fill="#fff"
            fill-opacity=".22"
            [attr.stroke]="ink"
            stroke-width="2.2"
          />
          <path
            d="M48 46.5 Q50 45 52 46.5 M30 46 L21 44 M70 46 L79 44"
            [attr.stroke]="ink"
            stroke-width="2"
            fill="none"
            stroke-linecap="round"
          />
        }
        @case ('sol') {
          <path
            d="M29 42 H48.5 V48 Q48.5 55.5 40 55.5 Q29 55.5 29 48Z M51.5 42 H71 V48 Q71 55.5 60 55.5 Q51.5 55.5 51.5 48Z"
            fill="#1d1b2e"
          />
          <path
            d="M48.5 44 H51.5 M29 45 L21 44 M71 45 L79 44"
            stroke="#1d1b2e"
            stroke-width="2.2"
            stroke-linecap="round"
          />
          <path
            d="M32 45 L37 45 M54.5 45 L59.5 45"
            stroke="#fff"
            stroke-width="1.8"
            stroke-linecap="round"
            opacity=".55"
          />
        }
      }

      <!-- gorros y adornos -->
      @switch (hat()) {
        @case ('lana') {
          <path d="M21 32 C21 12 35 5 50 5 C65 5 79 12 79 32Z" [attr.fill]="hatColor()" />
          <path
            d="M33 12 C38 8 45 7 50 7"
            stroke="#fff"
            stroke-width="2.4"
            opacity=".3"
            fill="none"
            stroke-linecap="round"
          />
          <rect x="18" y="26" width="64" height="11" rx="5.5" [attr.fill]="hatDark()" />
          <path
            d="M26 28 V35 M34 28 V35 M42 28 V35 M50 28 V35 M58 28 V35 M66 28 V35 M74 28 V35"
            stroke="#fff"
            stroke-width="1.6"
            opacity=".25"
            stroke-linecap="round"
          />
          <circle cx="50" cy="4" r="7" fill="#fff" />
          <circle cx="48" cy="2" r="2.4" fill="#fff" opacity=".7" />
        }
        @case ('gorra') {
          <path d="M21 37 C21 18 35 11 50 11 C65 11 79 18 79 37Z" [attr.fill]="hatColor()" />
          <path d="M50 11 V37" [attr.stroke]="hatDark()" stroke-width="1.4" />
          <circle cx="50" cy="11.5" r="2.6" [attr.fill]="hatDark()" />
          <path d="M48 35 Q72 29 92 37 Q90 43 74 42 Q60 41 48 41Z" [attr.fill]="hatDark()" />
          <path
            d="M33 18 C38 14 44 13 48 13"
            stroke="#fff"
            stroke-width="2.2"
            opacity=".3"
            fill="none"
            stroke-linecap="round"
          />
        }
        @case ('boina') {
          <g transform="rotate(-12 48 24)">
            <ellipse cx="48" cy="25" rx="33" ry="11" [attr.fill]="hatColor()" />
            <ellipse cx="48" cy="21" rx="27" ry="9" fill="#fff" opacity=".12" />
            <path
              d="M48 12 q1 -4 3 -5"
              [attr.stroke]="hatDark()"
              stroke-width="2.4"
              stroke-linecap="round"
              fill="none"
            />
          </g>
        }
        @case ('fiesta') {
          <g transform="rotate(10 56 18)">
            <path d="M44 30 L57 -2 L70 30 Q57 34 44 30Z" [attr.fill]="hatColor()" />
            <path
              d="M48 21 L66 23 M51 13 L63 14.5"
              stroke="#fff"
              stroke-width="2.6"
              opacity=".8"
              stroke-linecap="round"
            />
            <circle cx="57" cy="-3" r="4.4" fill="#ffd34d" />
          </g>
        }
        @case ('lazo') {
          <g transform="translate(66 21) rotate(18)">
            <path
              d="M0 0 C-6 -10 -17 -8 -16 0 C-17 8 -6 10 0 0Z M0 0 C6 -10 17 -8 16 0 C17 8 6 10 0 0Z"
              [attr.fill]="hatColor()"
            />
            <circle r="3.6" [attr.fill]="hatDark()" />
            <path
              d="M-11 -2 q3 -3 6 -1"
              stroke="#fff"
              stroke-width="1.6"
              opacity=".45"
              fill="none"
              stroke-linecap="round"
            />
          </g>
        }
        @case ('audifonos') {
          <path
            d="M19 46 C17 14 83 14 81 46"
            [attr.stroke]="hatDark()"
            stroke-width="5"
            fill="none"
            stroke-linecap="round"
          />
          <rect x="12" y="38" width="12" height="20" rx="6" [attr.fill]="hatColor()" />
          <rect x="76" y="38" width="12" height="20" rx="6" [attr.fill]="hatColor()" />
          <path
            d="M15 43 V52 M79 43 V52"
            stroke="#fff"
            stroke-width="1.8"
            opacity=".4"
            stroke-linecap="round"
          />
        }
      }
    </svg>
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'name() || null',
    '[style.--w.px]': 'size()',
  },
  styles: `
    :host {
      display: inline-block;
      width: var(--w);
      aspect-ratio: 100 / 128;
      flex-shrink: 0;
      line-height: 0;
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pawn {
  /** Color del área. */
  readonly color = input('#8b5cf6');
  readonly look = input<PawnLook>({});
  /** Ancho en píxeles; el alto se calcula solo. */
  readonly size = input(54);
  readonly name = input('');
  readonly shadow = input(false);

  protected readonly ink = '#2b2240';
  protected readonly rizos = RIZOS;

  protected readonly face = computed(() => this.look().face ?? 'sonriente');
  protected readonly glasses = computed(() => this.look().glasses ?? 'ninguna');
  protected readonly hat = computed(() => this.look().hat ?? 'ninguno');
  /** El moño no cabe bajo un gorro: solo se dibuja con lazo, audífonos o sin gorro. */
  protected readonly hair = computed(() => {
    const hair = this.look().hair ?? 'ninguno';
    const hat = this.hat();
    return hair === 'mono' && hat !== 'ninguno' && hat !== 'lazo' && hat !== 'audifonos'
      ? 'ninguno'
      : hair;
  });
  protected readonly hairColor = computed(() => this.look().hairColor ?? '#3b2a20');
  protected readonly hatColor = computed(() => this.look().hatColor ?? '#f59e0b');
  protected readonly hatDark = computed(() => mix(this.hatColor(), '#000000', 0.22));
  protected readonly scarfColor = computed(() => this.look().scarfColor ?? '#ef4444');
  protected readonly scarfDark = computed(() => mix(this.scarfColor(), '#000000', 0.12));
}
