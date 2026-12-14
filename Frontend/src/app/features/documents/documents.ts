import { Spotlight } from '../../shared/ui/spotlight';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { HrStore } from '../../core/data/hr-store';
import { Access } from '../../core/auth/access';
import { CompanyDocument, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { RelativeTimePipe } from '../../shared/pipes/relative-time.pipe';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

const CATEGORIES = ['Políticas', 'Cumplimiento', 'Procedimientos', 'Recursos', 'Formatos'];

/**
 * Documentos: repositorio central de políticas y procedimientos internos,
 * con confirmación de lectura y seguimiento de quién falta por leer.
 */
@Component({
  selector: 'hr-documents',
  imports: [Spotlight, Icon, Avatar, EmptyState, RelativeTimePipe],
  templateUrl: './documents.html',
  styleUrl: './documents.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Documents {
  protected readonly tenant = inject(TenantService);
  protected readonly store = inject(HrStore);
  protected readonly access = inject(Access);
  private readonly toast = inject(ToastService);

  protected readonly categories = CATEGORIES;
  protected readonly fullName = fullName;
  protected readonly category = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly detail = signal<CompanyDocument | null>(null);

  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly detailDialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');

  protected readonly me = this.store.me;
  protected readonly headcount = computed(() => this.store.employees.count());

  protected readonly list = computed(() => {
    const cat = this.category();
    const q = this.query().trim().toLowerCase();
    return this.store.documents
      .items()
      .filter((d) => !cat || d.category === cat)
      .filter((d) => !q || `${d.title} ${d.description}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  protected readonly pendingForMe = computed(() => {
    const me = this.me();
    return me ? this.store.documents.items().filter((d) => d.requiresAck && !d.acknowledgedBy.includes(me.id)) : [];
  });

  protected readonly overall = computed(() => {
    const docs = this.store.documents.items().filter((d) => d.requiresAck);
    const total = docs.length * this.headcount();
    const done = docs.reduce((s, d) => s + d.acknowledgedBy.length, 0);
    return total ? Math.round((done / total) * 100) : 100;
  });

  protected rate(d: CompanyDocument): number {
    return this.headcount() ? Math.round((d.acknowledgedBy.length / this.headcount()) * 100) : 0;
  }

  protected missing(d: CompanyDocument) {
    return this.store.employees.items().filter((e) => !d.acknowledgedBy.includes(e.id));
  }

  protected isAcked(d: CompanyDocument): boolean {
    const me = this.me();
    return !!me && d.acknowledgedBy.includes(me.id);
  }

  protected acknowledge(d: CompanyDocument): void {
    const me = this.me();
    if (!me || d.acknowledgedBy.includes(me.id)) return;
    this.store.documents.update(d.id, { acknowledgedBy: [...d.acknowledgedBy, me.id] });
    this.detail.set(this.store.documents.byId(d.id) ?? null);
    this.toast.show('Lectura confirmada ✍️');
  }

  protected remind(d: CompanyDocument): void {
    const n = this.missing(d).length;
    const me = this.me();
    if (!n || !me) return;
    this.store.announcements.add({
      title: `Recordatorio: lee “${d.title}”`,
      body: `${n} ${n === 1 ? 'persona aún no ha' : 'personas aún no han'} confirmado la lectura de este documento. Encuéntralo en el módulo de Documentos.`,
      authorId: me.id,
      pinned: false,
      createdAt: new Date().toISOString(),
      reactions: {},
    });
    this.toast.show(`Recordatorio publicado en Comunicados para ${n} ${n === 1 ? 'persona' : 'personas'}`);
  }

  protected open(d: CompanyDocument): void {
    this.detail.set(d);
    this.detailDialog().nativeElement.showModal();
  }

  protected openForm(): void {
    this.formDialog().nativeElement.showModal();
  }

  protected create(form: HTMLFormElement): void {
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (!title) return;
    const url = String(data.get('url') ?? '').trim();
    this.store.documents.add({
      title,
      category: String(data.get('category')),
      description: String(data.get('description') ?? '').trim(),
      url: url || undefined,
      requiresAck: data.get('requiresAck') === 'on',
      createdAt: new Date().toISOString(),
      acknowledgedBy: [],
    });
    form.reset();
    this.formDialog().nativeElement.close();
    this.toast.show('Documento publicado');
  }

  protected remove(d: CompanyDocument): void {
    this.store.documents.remove(d.id);
    this.detailDialog().nativeElement.close();
    this.toast.show('Documento eliminado', 'info', { label: 'Deshacer', run: () => this.store.documents.add(d) });
  }
}
