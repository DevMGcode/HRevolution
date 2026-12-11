import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'hr-empty',
  imports: [Icon],
  template: `
    <div class="bubble"><hr-icon [name]="icon()" [size]="26" /></div>
    <h3>{{ title() }}</h3>
    <p>{{ message() }}</p>
    <ng-content />
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      text-align: center;
      gap: 10px;
      padding: 48px 24px;
      border: 1.5px dashed var(--border-strong);
      border-radius: var(--radius-lg);
      color: var(--text-muted);
    }
    .bubble {
      width: 60px;
      height: 60px;
      border-radius: 20px;
      display: grid;
      place-items: center;
      background: var(--brand-soft);
      color: var(--brand);
      margin-bottom: 6px;
    }
    h3 {
      color: var(--text);
      font-size: 18px;
    }
    p {
      max-width: 42ch;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
  readonly icon = input('sparkles');
  readonly title = input.required<string>();
  readonly message = input('');
}
