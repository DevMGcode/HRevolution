import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AppConfigService } from '../../core/config/app-config';
import { HrStore } from '../../core/data/hr-store';
import { INDUSTRY_PRESETS, IndustryPreset } from '../../core/tenant/industry.presets';
import { MODULE_CATALOG } from '../../core/tenant/modules.catalog';
import { TenantService } from '../../core/tenant/tenant.service';
import { Icon } from '../../shared/ui/icon';
import { CountUp } from '../../shared/ui/count-up';
import { Spotlight } from '../../shared/ui/spotlight';
import { prefersReducedMotion } from '../../shared/motion/motion';
import { HeroScene } from './hero-scene';

@Component({
  selector: 'hr-landing',
  imports: [RouterLink, Icon, CountUp, Spotlight, HeroScene],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
  host: {
    '[style.--brand]': 'preview().primary',
    '[style.--accent]': 'preview().accent',
    '(pointermove)': 'tilt($event)',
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
    tech: 'Prisma Digital',
    retail: 'Mercado Vivo',
    health: 'Clínica Andes',
    manufacturing: 'Forja Industrial',
    education: 'Colegio Horizonte',
    services: 'Cumbre Consultores',
  };
  protected readonly previewName = computed(() => this.previewNames[this.preview().id]);
  protected readonly year = new Date().getFullYear();

  /** Palabra que rota en el titular: aquello con lo que se viste la plataforma. */
  protected readonly words = ['tu marca', 'tu cultura', 'tu gente', 'tu idioma'];
  protected readonly word = signal(0);
  /** Vocabulario que cambia en vivo en la tarjeta "Habla como tu empresa". */
  protected readonly terms = ['Colaboradores', 'Talento', 'Equipo', 'Squads', 'Personas'];
  protected readonly term = signal(0);
  /** Cifras que cuentan hacia arriba al aparecer. */
  protected readonly stats = [
    { value: 9, suffix: '', label: 'módulos conectados' },
    { value: 6, suffix: '', label: 'sectores listos para usar' },
    { value: 2, suffix: ' min', label: 'para tener tu espacio' },
    { value: 0, suffix: '', label: 'líneas de código' },
  ];
  protected readonly statsOn = signal(false);

  protected readonly features = [
    { icon: 'type', title: 'Habla como tu empresa', text: '¿Colaboradores, talento o equipo? ¿Áreas, tiendas o squads? Cambia el vocabulario y toda la interfaz se adapta.', demo: 'terms' },
    { icon: 'zap', title: 'Rápida como una app nativa', text: 'Paleta de comandos, atajos de teclado y respuestas instantáneas, incluso sin conexión.', demo: 'palette' },
    { icon: 'layers', title: 'Solo lo que necesitas', text: 'Activa o desactiva módulos en un clic. Empieza simple y crece sin migraciones.', demo: 'toggles' },
    { icon: 'building', title: 'Multiempresa de verdad', text: 'Varias organizaciones desde una sola cuenta. Ideal para grupos empresariales y consultoras.', demo: 'stack' },
    { icon: 'shield', title: 'Datos aislados por organización', text: 'Cada empresa vive en su propio espacio, con permisos por rol y un API seguro en Django.', demo: 'shield' },
  ];

  /** Experiencias que ninguna herramienta de RR. HH. tradicional ofrece. */
  protected readonly experiences = [
    { id: 'pulse', title: 'Pulso del equipo', text: 'Un orbe vivo que respira con la energía de tu gente: reconocimientos, pendientes y ausencias en una sola mirada.' },
    { id: 'year', title: 'Tu año', text: 'Historias a pantalla completa con los momentos de cada persona. Para compartir, celebrar y recordar.' },
    { id: 'badges', title: 'Logros', text: 'Niveles, insignias que giran en 3D y misiones de equipo. El reconocimiento se vuelve un juego.' },
    { id: 'office', title: 'La oficina', text: 'Un mapa isométrico vivo: quién está, quién descansa en la playa y quién llega con alfombra roja.' },
  ];

  protected readonly steps = [
    { n: '01', title: 'Cuéntanos de tu empresa', text: 'Nombre, sector y tamaño. Elegimos por ti una configuración inicial inteligente.' },
    { n: '02', title: 'Hazla tuya', text: 'Ajusta colores, logo, módulos y vocabulario con vista previa en vivo.' },
    { n: '03', title: 'Invita a tu gente', text: 'Tu equipo entra a un espacio que se siente de la casa desde el primer día.' },
  ];

  constructor() {
    const destroy = inject(DestroyRef);
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      // Entradas al hacer scroll: cada bloque .reveal aparece una sola vez.
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add('in');
            if ((e.target as HTMLElement).classList.contains('stats')) this.statsOn.set(true);
            io.unobserve(e.target);
          }
        },
        { threshold: 0.18 },
      );
      host.querySelectorAll('.reveal').forEach((el) => io.observe(el));
      if (prefersReducedMotion()) {
        this.statsOn.set(true);
        destroy.onDestroy(() => io.disconnect());
        return;
      }
      const a = setInterval(() => this.word.update((i) => (i + 1) % this.words.length), 2600);
      const b = setInterval(() => this.term.update((i) => (i + 1) % this.terms.length), 1800);
      destroy.onDestroy(() => {
        io.disconnect();
        clearInterval(a);
        clearInterval(b);
      });
    });
  }

  /** Inclinación 3D sutil de la vista previa según el puntero. */
  protected tilt(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    const host = e.currentTarget as HTMLElement;
    host.style.setProperty('--px', (e.clientX / innerWidth - 0.5).toFixed(3));
    host.style.setProperty('--py', (e.clientY / innerHeight - 0.5).toFixed(3));
  }

  protected launchDemo(): void {
    const preset = this.preview();
    // Una sola demo por sector: si ya existe, se reutiliza en vez de crear otra copia.
    const existing = this.tenant.demoTenants().find((t) => t.industry === preset.id);
    if (existing) {
      this.tenant.switchTo(existing.id);
    } else {
      this.tenant.create({ name: this.previewName(), industry: preset.id, demo: true });
      this.store.seedDemo();
    }
    this.router.navigateByUrl('/app');
  }
}
