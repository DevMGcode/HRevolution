import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Logo de la organización: imagen si la subieron, o monograma con su color. */
@Component({
  selector: 'hr-brand-mark',
  template: `
    @if (logo()) {
      <img [src]="logo()" [alt]="'Logo de ' + name()" />
    } @else {
      <span>{{ monogram() }}</span>
    }
  `,
  host: { '[style.--size.px]': 'size()' },
  styles: `
    :host {
      width: var(--size);
      height: var(--size);
      flex-shrink: 0;
      border-radius: calc(var(--size) * 0.3);
      display: grid;
      place-items: center;
      overflow: hidden;
      background: linear-gradient(135deg, var(--brand), var(--accent));
      color: var(--brand-ink);
      font-family: var(--font-display);
      font-weight: 800;
      font-size: calc(var(--size) * 0.42);
      box-shadow: 0 6px 16px -6px var(--brand-glow);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      background: #fff;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandMark {
  readonly name = input.required<string>();
  readonly logo = input<string | undefined>();
  readonly size = input(36);

  protected readonly monogram = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join(''),
  );
}
