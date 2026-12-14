import { MatRippleModule } from '@angular/material/core';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSliderModule } from '@angular/material/slider';
import { Spotlight } from '../../shared/ui/spotlight';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { HrStore } from '../../core/data/hr-store';
import { uid } from '../../core/storage';
import { MODULE_CATALOG } from '../../core/tenant/modules.catalog';
import { Branding, LeavePolicy, Terminology, ThemeMode } from '../../core/tenant/tenant.model';
import { Access, ROLE_LABEL } from '../../core/auth/access';
import { TenantService } from '../../core/tenant/tenant.service';
import { BrandMark } from '../../shared/ui/brand-mark';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';

type Tab = 'brand' | 'modules' | 'language' | 'structure' | 'data';

const TERM_FIELDS: { key: keyof Terminology; label: string; hint: string }[] = [
  { key: 'employees', label: 'Personas (plural)', hint: 'Colaboradores, Talento, Equipo…' },
  { key: 'employee', label: 'Persona (singular)', hint: 'Colaborador, Talento…' },
  { key: 'departments', label: 'Áreas (plural)', hint: 'Áreas, Tiendas, Squads…' },
  { key: 'department', label: 'Área (singular)', hint: 'Área, Tienda, Squad…' },
  { key: 'manager', label: 'Líder', hint: 'Jefe, Líder, Supervisor…' },
  { key: 'kudos', label: 'Reconocimientos', hint: 'Kudos, Aplausos…' },
];

@Component({
  selector: 'hr-settings',
  imports: [MatSlideToggleModule, MatSliderModule, MatRippleModule, Spotlight, Icon, BrandMark, RouterLink],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  protected readonly tenant = inject(TenantService);
  protected readonly access = inject(Access);
  protected readonly auth = inject(AuthService);
  protected readonly busy = signal(false);
  protected readonly roleLabel = ROLE_LABEL;
  private readonly store = inject(HrStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly tab = signal<Tab>('brand');
  protected readonly org = computed(() => this.tenant.current()!);
  protected readonly catalog = MODULE_CATALOG;
  protected readonly termFields = TERM_FIELDS;
  protected readonly newDept = signal('');
  protected readonly newValue = signal('');

  protected readonly tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'brand', label: 'Marca y apariencia', icon: 'palette' },
    { id: 'modules', label: 'Módulos', icon: 'layers' },
    { id: 'language', label: 'Vocabulario', icon: 'type' },
    { id: 'structure', label: 'Estructura y políticas', icon: 'building' },
    { id: 'data', label: 'Datos', icon: 'download' },
  ];

  // ---------------------------------------------------------------- marca

  protected setBranding(patch: Partial<Branding>): void {
    this.tenant.update({ branding: { ...this.org().branding, ...patch } });
  }

  protected setText(field: 'name' | 'tagline', value: string): void {
    if (field === 'name' && value.trim().length < 2) return;
    this.tenant.update({ [field]: value });
  }

  protected onLogo(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 400 * 1024) {
      this.toast.show('Usa una imagen de máximo 400 KB.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.setBranding({ logoUrl: reader.result as string });
    reader.readAsDataURL(file);
  }

  protected setTheme(theme: ThemeMode): void {
    this.tenant.setPrefs({ theme });
  }

  // ---------------------------------------------------------------- vocabulario

  protected setTerm(key: keyof Terminology, value: string): void {
    if (!value.trim()) return;
    this.tenant.update({ terminology: { ...this.org().terminology, [key]: value.trim() } });
  }

  // ---------------------------------------------------------------- estructura

  protected addDept(): void {
    const d = this.newDept().trim();
    if (!d || this.org().departments.includes(d)) return;
    this.tenant.update({ departments: [...this.org().departments, d] });
    this.newDept.set('');
  }

  protected removeDept(d: string): void {
    this.tenant.update({ departments: this.org().departments.filter((x) => x !== d) });
  }

  protected addValue(): void {
    const v = this.newValue().trim();
    if (!v || this.org().values.includes(v)) return;
    this.tenant.update({ values: [...this.org().values, v] });
    this.newValue.set('');
  }

  protected removeValue(v: string): void {
    this.tenant.update({ values: this.org().values.filter((x) => x !== v) });
  }

  protected updatePolicy(id: string, patch: Partial<LeavePolicy>): void {
    this.tenant.update({
      leavePolicies: this.org().leavePolicies.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  }

  protected addPolicy(): void {
    this.tenant.update({
      leavePolicies: [...this.org().leavePolicies, { id: uid('pol_'), name: 'Nueva política', daysPerYear: 1, color: '#64748b' }],
    });
  }

  protected removePolicy(id: string): void {
    this.tenant.update({ leavePolicies: this.org().leavePolicies.filter((p) => p.id !== id) });
  }

  // ---------------------------------------------------------------- datos

  protected exportConfig(): void {
    const blob = new Blob([this.tenant.exportConfig()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hrevolution-${this.org().slug}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.toast.show('Configuración descargada');
  }

  protected importConfig(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    file.text().then((text) => {
      try {
        const org = this.tenant.importConfig(text);
        this.toast.show(`Se creó el espacio “${org.name}” a partir de la plantilla`);
      } catch (e) {
        this.toast.show((e as Error).message || 'Archivo no válido', 'danger');
      }
    });
  }

  protected loadDemo(): void {
    if (!confirm('Esto reemplaza los datos actuales de este espacio por datos de ejemplo. ¿Continuar?')) return;
    this.store.seedDemo();
    this.toast.show('Datos de ejemplo cargados');
  }

  protected clearData(): void {
    if (!confirm('Se borrarán personas, vacantes, solicitudes y publicaciones de este espacio. ¿Continuar?')) return;
    this.store.clearAll();
    this.toast.show('Datos eliminados', 'info');
  }

  protected deleteWorkspace(): void {
    const name = this.org().name;
    const typed = prompt(`Para eliminar el espacio escribe su nombre: ${name}`);
    if (typed?.trim() !== name) return;
    this.tenant.remove(this.org().id);
    this.toast.show(`Espacio “${name}” eliminado`, 'info');
    this.router.navigateByUrl(this.tenant.hasWorkspace() ? '/app' : '/');
  }

  /** Derecho de acceso: descarga un JSON con los datos personales de la cuenta. */
  protected async downloadMyData(): Promise<void> {
    this.busy.set(true);
    try {
      const data = await this.auth.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `mis-datos-hrevolution-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      this.toast.show('No pudimos descargar tus datos. Intenta de nuevo.', 'danger');
    } finally {
      this.busy.set(false);
    }
  }

  /** Revocar la autorización: borra la cuenta tras confirmar con la contraseña. */
  protected async deleteAccount(): Promise<void> {
    const password = prompt(
      'Borrar tu cuenta es definitivo: pierdes el acceso a todas tus empresas.\n\nEscribe tu contraseña para confirmar:',
    );
    if (!password) return;
    this.busy.set(true);
    try {
      await this.auth.deleteAccount(password);
      this.toast.show('Tu cuenta fue borrada.', 'info');
      void this.router.navigateByUrl('/');
    } catch (err) {
      const detail = err instanceof HttpErrorResponse ? (err.error?.detail as string | undefined) : undefined;
      this.toast.show(detail ?? 'No pudimos borrar la cuenta. Intenta de nuevo.', 'danger');
    } finally {
      this.busy.set(false);
    }
  }
}
