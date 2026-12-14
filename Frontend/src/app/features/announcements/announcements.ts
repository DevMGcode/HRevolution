import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { Announcement, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { REACTIONS } from '../recognition/recognition';

@Component({
  selector: 'hr-announcements',
  imports: [Icon, Avatar, EmptyState, RelativeTimePipe],
  template: `
    <div class="page narrow">
      <header class="page-header">
        <div>
          <span class="eyebrow">Comunicación interna</span>
          <h1>Comunicados</h1>
          <p>Lo que pasa en {{ tenant.current()?.name }}, contado por su gente.</p>
        </div>
      </header>

      @if (access.canPublish()) {
      <form class="composer card" (submit)="$event.preventDefault(); publish()">
        <hr-avatar [name]="meName()" [size]="40" />
        <div class="composer-body">
          <input class="title-input" [value]="title()" (input)="title.set($any($event.target).value)" placeholder="Título del comunicado" aria-label="Título" maxlength="120" />
          <textarea [value]="body()" (input)="body.set($any($event.target).value)" placeholder="¿Qué quieres contarle al equipo?" aria-label="Contenido" rows="2"></textarea>
          <div class="composer-foot">
            <label class="pin-toggle"><input type="checkbox" [checked]="pinned()" (change)="pinned.set(!pinned())" /> Fijar arriba</label>
            <button type="submit" class="btn primary sm" [disabled]="!title().trim() || !body().trim()">Publicar</button>
          </div>
        </div>
      </form>
      }

      @for (a of feed(); track a.id) {
        <article class="post card" [class.is-pinned]="a.pinned">
          <header>
            <hr-avatar [name]="store.nameOf(a.authorId)" [size]="40" />
            <div>
              <strong>{{ store.nameOf(a.authorId) }}</strong>
              <small>{{ a.createdAt | relativeTime }}</small>
            </div>
            @if (a.pinned) {
              <span class="badge brand"><hr-icon name="pin2" [size]="12" /> Fijado</span>
            }
            @if (access.canPublish()) {
            <div class="post-actions">
              <button type="button" class="btn ghost icon sm" (click)="togglePin(a)" [attr.aria-label]="a.pinned ? 'Desfijar' : 'Fijar'"><hr-icon name="pin2" [size]="14" /></button>
              <button type="button" class="btn ghost icon sm" (click)="remove(a)" aria-label="Eliminar"><hr-icon name="trash" [size]="14" /></button>
            </div>
            }
          </header>
          <h2>{{ a.title }}</h2>
          <p>{{ a.body }}</p>
          <div class="reactions">
            @for (e of reactions; track e) {
              <button type="button" class="reaction" [class.has]="(a.reactions[e] ?? 0) > 0" (click)="react(a, e)" [attr.aria-label]="'Reaccionar con ' + e">
                {{ e }} @if (a.reactions[e]) { <span>{{ a.reactions[e] }}</span> }
              </button>
            }
          </div>
        </article>
      } @empty {
        <hr-empty icon="megaphone" title="Aún no hay comunicados" message="Publica el primero: una bienvenida, una buena noticia o un recordatorio." />
      }
    </div>
  `,
  styles: `
    .narrow {
      max-width: 760px;
    }
    .composer {
      display: flex;
      gap: 14px;
      margin-bottom: 20px;
    }
    .composer-body {
      flex: 1;
      display: grid;
      gap: 6px;
    }
    .title-input,
    textarea {
      border: 0;
      background: none;
      outline: none;
      resize: none;
      color: var(--text);
    }
    .title-input {
      font-family: var(--font-display);
      font-size: 18px;
      font-weight: 700;
    }
    textarea {
      font-size: 15px;
    }
    .composer-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 10px;
      border-top: 1px solid var(--border);
    }
    .pin-toggle {
      display: flex;
      gap: 8px;
      align-items: center;
      font-size: 13px;
      color: var(--text-muted);
      input {
        accent-color: var(--brand);
      }
    }
    .post {
      display: grid;
      gap: 10px;
      margin-bottom: 14px;
      animation: page-in 0.4s var(--ease-out);
      header {
        display: flex;
        align-items: center;
        gap: 12px;
        div:not(.post-actions) {
          display: grid;
          line-height: 1.3;
        }
        small {
          font-size: 12px;
          color: var(--text-subtle);
        }
      }
      h2 {
        font-size: 20px;
      }
      p {
        color: var(--text-muted);
        white-space: pre-line;
      }
      &.is-pinned {
        border-color: var(--brand-200);
        background:
          radial-gradient(80% 80% at 100% 0%, var(--brand-soft), transparent 70%),
          var(--surface-strong);
      }
    }
    .post-actions {
      margin-left: auto;
      display: flex;
      gap: 2px;
    }
    .reactions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .reaction {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 30px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface-strong);
      cursor: pointer;
      opacity: 0.55;
      transition:
        opacity 0.2s ease,
        transform 0.2s var(--ease-spring);
      span {
        font-size: 12px;
        font-weight: 700;
      }
      &.has,
      &:hover {
        opacity: 1;
      }
      &:active {
        transform: scale(1.2);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Announcements {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);

  protected readonly reactions = REACTIONS;
  protected readonly title = signal('');
  protected readonly body = signal('');
  protected readonly pinned = signal(false);
  protected readonly meName = computed(() => fullName(this.store.me()));

  protected readonly feed = computed(() =>
    [...this.store.announcements.items()].sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt),
    ),
  );

  protected publish(): void {
    const authorId = this.store.me()?.id;
    if (!authorId) {
      this.toast.show('Agrega primero a una persona al directorio para publicar.', 'info');
      return;
    }
    this.store.announcements.add({
      title: this.title().trim(),
      body: this.body().trim(),
      pinned: this.pinned(),
      authorId,
      createdAt: new Date().toISOString(),
      reactions: {},
    });
    this.title.set('');
    this.body.set('');
    this.pinned.set(false);
    this.toast.show('Comunicado publicado 📣');
  }

  protected react(a: Announcement, emoji: string): void {
    this.store.announcements.update(a.id, { reactions: { ...a.reactions, [emoji]: (a.reactions[emoji] ?? 0) + 1 } });
  }

  protected togglePin(a: Announcement): void {
    this.store.announcements.update(a.id, { pinned: !a.pinned });
  }

  protected remove(a: Announcement): void {
    this.store.announcements.remove(a.id);
    this.toast.show('Comunicado eliminado', 'info', { label: 'Deshacer', run: () => this.store.announcements.add(a) });
  }
}
