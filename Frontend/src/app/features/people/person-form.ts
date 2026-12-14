import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HrStore } from '../../core/data/hr-store';
import { Employee, fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';

export type PersonDraft = Omit<Employee, 'id'>;

/** Formulario reutilizable para crear o editar una persona. */
@Component({
  selector: 'hr-person-form',
  imports: [ReactiveFormsModule, Icon],
  template: `
    <dialog #dialog class="sheet" (close)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()">
        <div class="sheet-head">
          <h2>{{ personalOnly() ? 'Editar mis datos' : person() ? 'Editar perfil' : 'Nueva persona' }}</h2>
          <button type="button" class="btn ghost icon" (click)="dialog.close()" aria-label="Cerrar"><hr-icon name="x" /></button>
        </div>
        <div class="sheet-body">
          @if (personalOnly()) {
            <p class="locked-note" role="note"><hr-icon name="lock" [size]="14" /> Puedes cambiar tu celular, habilidades, historial y redes. Nombre, correo, cargo, área, líder y estado los actualiza un administrador.</p>
          }
          <div class="form-grid">
            <label class="field"><span>Nombres *</span><input class="input" formControlName="firstName" autocomplete="given-name" /></label>
            <label class="field"><span>Primer apellido *</span><input class="input" formControlName="lastName" autocomplete="family-name" /></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Segundo apellido</span><input class="input" formControlName="secondLastName" /></label>
            <label class="field"><span>Fase / grupo</span><input class="input" formControlName="group" placeholder="Grupo 1" /></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Correo *</span><input class="input" type="email" formControlName="email" /></label>
            <label class="field"><span>Celular</span><input class="input" type="tel" formControlName="phone" /></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Cargo *</span><input class="input" formControlName="role" /></label>
            <label class="field">
              <span>{{ terms().department }}</span>
              <select class="select" formControlName="department">
                @for (d of departments(); track d) {
                  <option [value]="d">{{ d }}</option>
                }
              </select>
            </label>
          </div>
          <div class="form-grid">
            <label class="field">
              <span>{{ terms().manager }}</span>
              <select class="select" formControlName="managerId">
                <option value="">Sin asignar</option>
                @for (e of managers(); track e.id) {
                  <option [value]="e.id">{{ name(e) }}</option>
                }
              </select>
            </label>
            <label class="field">
              <span>Estado</span>
              <select class="select" formControlName="status">
                <option value="active">Activo</option>
                <option value="onboarding">En ingreso</option>
                <option value="leave">De licencia</option>
              </select>
            </label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Ubicación</span><input class="input" formControlName="location" /></label>
            <label class="field"><span>Fecha de ingreso</span><input class="input" type="date" formControlName="startDate" /></label>
          </div>
          <label class="field">
            <span>Habilidades (separadas por coma)</span>
            <input class="input" formControlName="skills" placeholder="Liderazgo, Excel, Inglés" />
          </label>
          <label class="field">
            <span>Historial laboral</span>
            <textarea class="textarea" formControlName="workHistory" rows="2"></textarea>
          </label>
          <fieldset class="social">
            <legend>Redes sociales (opcional)</legend>
            <div class="form-grid">
              <label class="field"><span>Facebook</span><input class="input" type="url" formControlName="facebook" placeholder="https://facebook.com/…" /></label>
              <label class="field"><span>Instagram</span><input class="input" type="url" formControlName="instagram" placeholder="https://instagram.com/…" /></label>
              <label class="field"><span>X / Twitter</span><input class="input" type="url" formControlName="twitter" placeholder="https://x.com/…" /></label>
            </div>
          </fieldset>
          @if (form.invalid && form.touched) {
            <p class="error" role="alert">Revisa los campos obligatorios y el formato del correo.</p>
          }
        </div>
        <div class="sheet-foot">
          <button type="button" class="btn ghost" (click)="dialog.close()">Cancelar</button>
          <button type="submit" class="btn primary">{{ person() ? 'Guardar cambios' : 'Agregar persona' }}</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    .social {
      border: 0;
      padding: 0;
      margin: 0;
    }
    legend {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-muted);
      margin-bottom: 8px;
    }
    .locked-note {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      margin: 0 0 4px;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--text-muted);
      background: var(--brand-soft);
    }
    .error {
      color: var(--danger);
      font-size: 13px;
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonForm {
  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantService);
  private readonly store = inject(HrStore);

  readonly person = input<Employee | null>(null);
  /** La persona edita su propio perfil: solo los datos personales (igual que en el API). */
  readonly personalOnly = input(false);
  readonly saved = output<PersonDraft>();
  readonly savedPersonal = output<Partial<PersonDraft>>();
  readonly closed = output<void>();

  protected readonly terms = this.tenant.terms;
  protected readonly departments = () => this.tenant.current()?.departments ?? [];
  protected readonly managers = () => this.store.employees.items().filter((e) => e.id !== this.person()?.id);
  protected readonly name = fullName;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly form = this.fb.nonNullable.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    secondLastName: [''],
    group: [''],
    workHistory: [''],
    facebook: [''],
    instagram: [''],
    twitter: [''],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    role: ['', Validators.required],
    department: [''],
    managerId: [''],
    status: ['active' as Employee['status']],
    location: [''],
    startDate: [new Date().toISOString().slice(0, 10)],
    skills: [''],
  });

  constructor() {
    effect(() => {
      const p = this.person();
      this.form.reset({
        firstName: p?.firstName ?? '',
        lastName: p?.lastName ?? '',
        secondLastName: p?.secondLastName ?? '',
        group: p?.group ?? '',
        workHistory: p?.workHistory ?? '',
        facebook: p?.social?.facebook ?? '',
        instagram: p?.social?.instagram ?? '',
        twitter: p?.social?.twitter ?? '',
        email: p?.email ?? '',
        phone: p?.phone ?? '',
        role: p?.role ?? '',
        department: p?.department ?? this.departments()[0] ?? '',
        managerId: p?.managerId ?? '',
        status: p?.status ?? 'active',
        location: p?.location ?? '',
        startDate: p?.startDate ?? new Date().toISOString().slice(0, 10),
        skills: p?.skills.join(', ') ?? '',
      });
      const locked = ['firstName', 'lastName', 'secondLastName', 'group', 'email', 'role', 'department', 'managerId', 'status', 'location', 'startDate'] as const;
      for (const name of locked) {
        const control = this.form.controls[name];
        if (this.personalOnly()) control.disable({ emitEvent: false });
        else control.enable({ emitEvent: false });
      }
    });
  }

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { facebook, instagram, twitter, ...v } = this.form.getRawValue();
    const social = Object.fromEntries(
      Object.entries({ facebook, instagram, twitter }).filter(([, url]) => url.trim()),
    );
    const skills = v.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (this.personalOnly()) {
      this.savedPersonal.emit({ phone: v.phone, workHistory: v.workHistory, social, skills });
      this.dialog().nativeElement.close();
      return;
    }
    this.saved.emit({
      ...v,
      social,
      photoUrl: this.person()?.photoUrl,
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      email: v.email.trim().toLowerCase(),
      managerId: v.managerId || null,
      skills,
      birthday: this.person()?.birthday,
      bio: this.person()?.bio,
    });
    this.dialog().nativeElement.close();
  }
}
