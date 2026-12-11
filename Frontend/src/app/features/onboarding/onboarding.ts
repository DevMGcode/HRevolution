import { celebrate } from '../../shared/motion/motion';
import { MatRippleModule } from '@angular/material/core';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSliderModule } from '@angular/material/slider';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { HrStore } from '../../core/data/hr-store';
import { INDUSTRY_PRESETS, presetById } from '../../core/tenant/industry.presets';
import { MODULE_CATALOG } from '../../core/tenant/modules.catalog';
import { IndustryId, ModuleId } from '../../core/tenant/tenant.model';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';
import { BrandMark } from '../../shared/ui/brand-mark';
import { ToastService } from '../../shared/ui/toast.service';

const SIZES = ['1-10', '11-50', '51-200', '201-1000', '1000+'];
const MAX_LOGO_BYTES = 400 * 1024;

@Component({
  selector: 'hr-onboarding',
  imports: [MatSlideToggleModule, MatSliderModule, MatRippleModule, RouterLink, Icon, BrandMark],
  templateUrl: './onboarding.html',
  styleUrl: './onboarding.scss',
  host: {
    '[style.--brand]': 'primary()',
    '[style.--accent]': 'accent()',
    '[style.--radius]': 'radius() + "px"',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Onboarding {
  private readonly tenant = inject(TenantService);
  private readonly store = inject(HrStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);

  protected readonly presets = INDUSTRY_PRESETS;
  protected readonly catalog = MODULE_CATALOG;
  protected readonly sizes = SIZES;
  protected readonly stepLabels = ['Tu empresa', 'Tu marca', 'Tu forma de trabajar', '¡Listo!'];
  protected readonly hasWorkspace = this.tenant.hasWorkspace;

  protected readonly step = signal(0);
  protected readonly busy = signal(false);
  protected readonly name = signal('');
  protected readonly industry = signal<IndustryId>('tech');
  protected readonly size = signal('11-50');
  protected readonly primary = signal(INDUSTRY_PRESETS[0].primary);
  protected readonly accent = signal(INDUSTRY_PRESETS[0].accent);
  protected readonly radius = signal(16);
  protected readonly logo = signal<string | undefined>(undefined);
  protected readonly modules = signal<ModuleId[]>([...INDUSTRY_PRESETS[0].modules]);
  protected readonly employeesLabel = signal(INDUSTRY_PRESETS[0].terminology.employees);
  // Con una cuenta real se empieza limpio; la demo es para quien solo explora.
  protected readonly withDemo = signal(!this.auth.isLoggedIn());

  protected readonly preset = computed(() => presetById(this.industry()));
  protected readonly displayName = computed(() => this.name().trim() || 'Tu empresa');
  protected readonly labelOptions = ['Colaboradores', 'Talento', 'Equipo', 'Personas', 'Empleados'];
  protected readonly colorOptions = ['#772bfc', '#3125ff', '#e2485d', '#0ea5a4', '#2563eb', '#7c3aed', '#0f766e', '#f97316', '#111827'];

  protected readonly canContinue = computed(() => (this.step() === 0 ? this.name().trim().length >= 2 : true));

  protected selectIndustry(id: IndustryId): void {
    const p = presetById(id);
    this.industry.set(id);
    this.primary.set(p.primary);
    this.accent.set(p.accent);
    this.modules.set([...p.modules]);
    this.employeesLabel.set(p.terminology.employees);
  }

  protected toggleModule(id: ModuleId): void {
    this.modules.update((list) => (list.includes(id) ? list.filter((m) => m !== id) : [...list, id]));
  }

  protected next(): void {
    if (!this.canContinue()) return;
    if (this.step() < this.stepLabels.length - 1) this.step.update((s) => s + 1);
  }

  protected back(): void {
    this.step.update((s) => Math.max(0, s - 1));
  }

  protected onLogo(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.toast.show('El logo debe ser una imagen.', 'danger');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.toast.show('El logo debe pesar menos de 400 KB.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.logo.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  protected async finish(): Promise<void> {
    if (this.busy()) return;
    if (this.name().trim().length < 2) {
      this.step.set(0);
      return;
    }
    this.busy.set(true);
    // El espacio se activa solo cuando ya existe en el servidor: así ninguna
    // petición sale con una organización que el API todavía no conoce.
    const created = this.tenant.create(
      {
        name: this.name(),
        industry: this.industry(),
        size: this.size(),
        primary: this.primary(),
        accent: this.accent(),
        logoUrl: this.logo(),
        modules: this.modules(),
        employeesLabel: this.employeesLabel(),
      },
      false,
    );
    this.tenant.pendingPublish.set(created.id);
    const org = { ...created, branding: { ...created.branding, radius: this.radius() } };
    this.tenant.tenants.update((list) => list.map((t) => (t.id === org.id ? org : t)));
    let published = true;
    try {
      await this.auth.publishOrganization(org);
    } catch {
      published = false;
    }
    this.tenant.pendingPublish.set(null);
    this.tenant.switchTo(org.id);
    if (this.withDemo()) this.store.seedDemo();
    else this.store.linkAccount();
    this.busy.set(false);
    this.toast.show(
      published
        ? `¡Te damos la bienvenida a ${org.name}! Tu espacio está listo.`
        : 'Tu espacio quedó guardado en este dispositivo; lo sincronizaremos cuando haya conexión.',
      published ? 'success' : 'info',
    );
    this.router.navigateByUrl('/app').then(() => setTimeout(() => celebrate(), 300));
  }
}
