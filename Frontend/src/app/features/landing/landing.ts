import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AppConfigService } from '../../core/config/app-config';
import { HrStore } from '../../core/data/hr-store';
import { INDUSTRY_PRESETS, IndustryPreset } from '../../core/tenant/industry.presets';
import { MODULE_CATALOG } from '../../core/tenant/modules.catalog';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'hr-landing',
  imports: [RouterLink, Icon],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
  host: {
    '[style.--brand]': 'preview().primary',
    '[style.--accent]': 'preview().accent',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landing {
  protected readonly tenant = inject(TenantService);
  protected readonly config = inject(AppConfigService);
  private readonly store = inject(HrStore);
  private readonly router = inject(Router);

  protected readonly presets = INDUSTRY_PRESETS;
  protected readonly modules = MODULE_CATALOG;
  protected readonly preview = signal<IndustryPreset>(INDUSTRY_PRESETS[0]);
  protected readonly previewNames: Record<string, string> = {
    tech: 'Nébula Labs',
    retail: 'Mercado Vivo',
    health: 'Clínica Andes',
    manufacturing: 'Forja Industrial',
    education: 'Colegio Horizonte',
    services: 'Cumbre Consultores',
  };
  protected readonly previewName = computed(() => this.previewNames[this.preview().id]);
  protected readonly year = new Date().getFullYear();

  protected readonly features = [
    { icon: 'palette', title: 'Tu marca, no la nuestra', text: 'Colores, logo, forma de los componentes y tema claro u oscuro. Cada empresa siente la plataforma como propia.' },
    { icon: 'type', title: 'Habla como tu empresa', text: '¿Colaboradores, talento o equipo? ¿Áreas, tiendas o squads? Cambia el vocabulario y toda la interfaz se adapta.' },
    { icon: 'layers', title: 'Solo lo que necesitas', text: 'Activa o desactiva módulos en un clic. Empieza simple y crece sin migraciones.' },
    { icon: 'zap', title: 'Rápida como una app nativa', text: 'Paleta de comandos, atajos de teclado y respuestas instantáneas, incluso sin conexión.' },
    { icon: 'building', title: 'Multiempresa de verdad', text: 'Administra varias organizaciones desde una sola cuenta. Ideal para grupos empresariales y consultoras.' },
    { icon: 'shield', title: 'Datos aislados por organización', text: 'Cada empresa vive en su propio espacio, con permisos por rol y un API seguro en Django.' },
  ];

  protected readonly steps = [
    { n: '01', title: 'Cuéntanos de tu empresa', text: 'Nombre, sector y tamaño. Elegimos por ti una configuración inicial inteligente.' },
    { n: '02', title: 'Hazla tuya', text: 'Ajusta colores, logo, módulos y vocabulario con vista previa en vivo.' },
    { n: '03', title: 'Invita a tu gente', text: 'Tu equipo entra a un espacio que se siente de la casa desde el primer día.' },
  ];

  protected launchDemo(): void {
    const preset = this.preview();
    this.tenant.create({ name: this.previewName(), industry: preset.id });
    this.store.seedDemo();
    this.router.navigateByUrl('/app');
  }
}
