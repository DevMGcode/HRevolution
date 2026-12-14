import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { Notifications } from '../core/data/notifications';
import { RelativeTimePipe } from '../shared/pipes/relative-time.pipe';
import { Icon } from '../shared/ui/icon';

/** Campanita de la barra superior con los avisos de quien usa la app. */
@Component({
  selector: 'hr-notification-bell',
  imports: [MatMenuModule, RouterLink, Icon, RelativeTimePipe],
  template: `
    <button
      type="button"
      class="btn ghost icon bell"
      [matMenuTriggerFor]="panel"
      (menuClosed)="notices.markAllRead()"
      [attr.aria-label]="notices.unread() ? 'Avisos: ' + notices.unread() + ' nuevos' : 'Avisos'"
    >
      <hr-icon weight="duotone" name="bell" />
      @if (notices.unread()) {
        <span class="dot" aria-hidden="true">{{ notices.unread() > 9 ? '9+' : notices.unread() }}</span>
      }
    </button>
    <mat-menu #panel="matMenu" xPosition="before" class="notice-panel">
      <div class="head" (click)="$event.stopPropagation()">
        <strong>Avisos</strong>
        @if (notices.unread()) {
          <small>{{ notices.unread() }} {{ notices.unread() === 1 ? 'nuevo' : 'nuevos' }}</small>
        }
      </div>
      @for (n of notices.items().slice(0, 12); track n.id) {
        <a mat-menu-item class="notice" [class.new]="notices.isNew(n)" [routerLink]="n.route">
          <span class="ico" [attr.data-tone]="n.tone"><hr-icon [name]="n.icon" [size]="16" /></span>
          <span class="txt">
            <b>{{ n.title }}</b>
            @if (n.body) {
              <span class="body">{{ n.body }}</span>
            }
            <small>{{ n.at | relativeTime }}</small>
          </span>
        </a>
      } @empty {
        <p class="empty" (click)="$event.stopPropagation()">Todo al día ✨<br /><small>Aquí verás tus solicitudes, sus respuestas y tus reconocimientos.</small></p>
      }
    </mat-menu>
  `,
  styles: `
    :host {
      display: contents;
    }
    .bell {
      position: relative;
    }
    .dot {
      position: absolute;
      top: 2px;
      right: 2px;
      min-width: 17px;
      height: 17px;
      padding: 0 4px;
      border-radius: 999px;
      display: grid;
      place-items: center;
      font-size: 10px;
      font-weight: 800;
      color: #fff;
      background: var(--danger);
      box-shadow: 0 0 0 2px var(--surface);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBell {
  protected readonly notices = inject(Notifications);
}
