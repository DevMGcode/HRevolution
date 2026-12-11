import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Avatar con foto o, si no hay, iniciales con un degradado determinista según el nombre. */
@Component({
  selector: 'hr-avatar',
  template: `@if (src()) {
      <img [src]="src()" alt="" />
    } @else {
      {{ initials() }}
    }`,
  host: {
    '[style.--size.px]': 'size()',
    '[style.background]': 'background()',
    '[attr.title]': 'name()',
    role: 'img',
    '[attr.aria-label]': 'name()',
  },
  styles: `
    :host {
      width: var(--size);
      height: var(--size);
      flex-shrink: 0;
      border-radius: 50%;
      display: inline-grid;
      place-items: center;
      font-weight: 700;
      font-size: calc(var(--size) * 0.38);
      color: #fff;
      letter-spacing: 0.02em;
      box-shadow: inset 0 0 0 1px oklch(1 0 0 / 0.18);
      user-select: none;
      overflow: hidden;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(36);
  readonly src = input<string | undefined>();

  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join(''),
  );

  protected readonly background = computed(() => {
    let hash = 0;
    for (const ch of this.name()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const hue = hash % 360;
    return `linear-gradient(135deg, oklch(0.68 0.16 ${hue}), oklch(0.56 0.17 ${(hue + 40) % 360}))`;
  });
}
