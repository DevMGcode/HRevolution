import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Insights } from '../../core/data/insights';
import { HrStore } from '../../core/data/hr-store';
import { fullName } from '../../core/data/models';
import { TenantService } from '../../core/tenant/tenant.service';
import { celebrate, haptic, prefersReducedMotion } from '../../shared/motion/motion';
import { Avatar } from '../../shared/ui/avatar';
import { CountUp } from '../../shared/ui/count-up';
import { ToastService } from '../../shared/ui/toast.service';

type Visual = 'stars' | 'hearts' | 'orbit' | 'books' | 'rings' | 'confetti' | 'none';

interface Slide {
  id: string;
  theme: [string, string, string];
  kicker: string;
  title: string;
  big?: number;
  decimals?: number;
  unit?: string;
  emoji?: string;
  line?: string;
  visual: Visual;
  avatar?: string;
}

const DURATION = 6500;

/**
 * "Tu año": historias a pantalla completa con el resumen de cada persona
 * (y de la organización), al estilo de los resúmenes anuales de las apps
 * de música. Se avanza tocando, con flechas o solo; mantener presionado pausa.
 */
@Component({
  selector: 'hr-wrapped',
  imports: [RouterLink, Avatar, CountUp],
  templateUrl: './wrapped.html',
  styleUrl: './wrapped.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'key($event)',
  },
})
export class Wrapped {
  private readonly insights = inject(Insights);
  private readonly store = inject(HrStore);
  private readonly tenant = inject(TenantService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly index = signal(0);
  protected readonly paused = signal(false);
  protected readonly elapsed = signal(0);
  protected readonly year = new Date().getFullYear();
  protected readonly org = computed(() => this.tenant.current()?.name ?? 'tu empresa');
  protected readonly me = this.store.me;

  protected readonly stats = computed(() => {
    const me = this.me();
    return me ? this.insights.statsFor(me) : null;
  });

  protected readonly level = computed(() => {
    const st = this.stats();
    if (!st) return null;
    const badges = this.insights.badgesFor(st);
    return { ...this.insights.levelFor(badges, st), unlocked: badges.filter((b) => b.unlocked).length, total: badges.length };
  });

  protected readonly slides = computed<Slide[]>(() => {
    const st = this.stats();
    const me = this.me();
    if (!st || !me) return [];
    const org = this.org();
    const lv = this.level()!;
    const years = Math.floor(st.tenureDays / 365);
    const months = Math.floor((st.tenureDays % 365) / 30);
    const people = this.store.employees.count();
    const allKudos = this.store.kudos.count();
    const newcomers = this.store.employees.items().filter((e) => e.status === 'onboarding').length;
    const tenureText = years ? `${years} ${years === 1 ? 'año' : 'años'}${months ? ` y ${months} ${months === 1 ? 'mes' : 'meses'}` : ''}` : `${months} ${months === 1 ? 'mes' : 'meses'}`;

    const list: Slide[] = [
      {
        id: 'intro',
        theme: ['#2e0b6b', '#7c3aed', '#f472b6'],
        kicker: `Tu ${this.year}`,
        title: `${me.firstName}, este fue tu año en ${org}`,
        emoji: '✨',
        line: 'Prepárate: hay números que te van a sorprender.',
        visual: 'stars',
      },
      {
        id: 'tenure',
        theme: ['#06283d', '#0ea5e9', '#22d3ee'],
        kicker: 'Tu historia',
        title: 'días haciendo parte del equipo',
        big: st.tenureDays,
        line: `Eso es ${tenureText} construyendo ${org}.`,
        visual: 'rings',
      },
      {
        id: 'received',
        theme: ['#4a044e', '#db2777', '#fb7185'],
        kicker: 'Te reconocieron',
        title: st.kudosReceived === 1 ? 'kudo recibido' : 'kudos recibidos',
        big: st.kudosReceived,
        line: st.topValue ? `Lo que más valoran de ti: “${st.topValue}”.` : 'Este año viene tu primer aplauso. ¡Se siente cerca!',
        visual: 'hearts',
      },
      // Sin kudos entregados la historia se omite: el año se cuenta en positivo.
      ...(st.kudosGiven === 0 ? [] : [<Slide>{
        id: 'given',
        theme: ['#422006', '#d97706', '#fde047'],
        kicker: 'Encendiste el día de otros',
        title: st.kudosGiven === 1 ? 'reconocimiento entregado' : 'reconocimientos entregados',
        big: st.kudosGiven,
        line: 'Cada uno hizo que alguien se sintiera visto.',
        visual: 'confetti' as Visual,
      }]),
    ];
    if (st.bestBuddy)
      list.push({
        id: 'buddy',
        theme: ['#052e16', '#059669', '#a3e635'],
        kicker: 'Tu dupla del año',
        title: fullName(st.bestBuddy),
        avatar: fullName(st.bestBuddy),
        line: 'Con quien más reconocimientos cruzaste. Gran equipo.',
        visual: 'orbit',
      });
    list.push(
      {
        id: 'learning',
        theme: ['#1e1b4b', '#4f46e5', '#818cf8'],
        kicker: 'Creciste',
        title: 'horas de aprendizaje',
        big: st.hours,
        line: `${st.coursesDone} ${st.coursesDone === 1 ? 'curso completado' : 'cursos completados'}${st.coursesActive ? ` y ${st.coursesActive} en camino` : ''}.`,
        visual: 'books',
      },
      {
        id: 'company',
        theme: ['#0b1020', '#7c3aed', '#06b6d4'],
        kicker: `Juntos en ${org}`,
        title: 'personas, una sola historia',
        big: people,
        line: `${allKudos} kudos entre todos${newcomers ? ` y ${newcomers} ${newcomers === 1 ? 'persona nueva llegando' : 'personas nuevas llegando'}` : ''}.`,
        visual: 'stars',
      },
      {
        id: 'level',
        theme: ['#3b0764', '#a21caf', '#fbbf24'],
        kicker: 'Tu nivel',
        title: lv.title,
        big: lv.level,
        unit: 'nivel',
        line: `${lv.unlocked} de ${lv.total} insignias desbloqueadas · ${lv.xp} XP`,
        visual: 'rings',
      },
      {
        id: 'final',
        theme: ['#1a0b3b', '#6d28d9', '#ec4899'],
        kicker: 'Tu año en una tarjeta',
        title: 'Gracias por hacer parte',
        visual: 'confetti',
      },
    );
    return list;
  });

  protected readonly current = computed(() => this.slides()[this.index()]);
  protected readonly hearts = Array.from({ length: 18 }, (_, i) => ({ x: (i * 37) % 100, d: (i * 0.53) % 5, s: 0.7 + ((i * 7) % 10) / 10 }));
  protected readonly bits = Array.from({ length: 40 }, (_, i) => ({ x: (i * 53) % 100, y: (i * 29) % 100, d: (i * 0.37) % 4, r: (i * 47) % 360, c: i % 5 }));

  private last = 0;
  private raf = 0;
  private pressAt = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    document.documentElement.classList.add('hr-wrapped-open');
    destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.raf);
      document.documentElement.classList.remove('hr-wrapped-open');
    });
    if (!prefersReducedMotion()) this.tick(performance.now());

    effect(() => {
      if (this.current()?.id === 'final') setTimeout(() => celebrate(), 350);
    });
  }

  private tick = (now: number): void => {
    const dt = this.last ? now - this.last : 0;
    this.last = now;
    if (!this.paused() && this.current()?.id !== 'final') {
      const e = this.elapsed() + dt;
      if (e >= DURATION) this.next();
      else this.elapsed.set(e);
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  protected progressOf(i: number): number {
    if (i < this.index()) return 1;
    if (i > this.index()) return 0;
    return this.current()?.id === 'final' ? 1 : this.elapsed() / DURATION;
  }

  protected next(): void {
    if (this.index() < this.slides().length - 1) {
      this.index.update((i) => i + 1);
      this.elapsed.set(0);
      haptic(6);
    }
  }

  protected prev(): void {
    if (this.index() > 0) this.index.update((i) => i - 1);
    this.elapsed.set(0);
    haptic(6);
  }

  protected goTo(i: number): void {
    this.index.set(i);
    this.elapsed.set(0);
  }

  protected press(): void {
    this.pressAt = performance.now();
    this.paused.set(true);
  }

  protected release(e: PointerEvent): void {
    this.paused.set(false);
    // Toque corto = navegar; mantener = solo pausar.
    if (performance.now() - this.pressAt > 260) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a')) return;
    if (e.clientX < window.innerWidth * 0.3) this.prev();
    else this.next();
  }

  protected key(e: KeyboardEvent): void {
    if (e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      this.next();
    } else if (e.key === 'ArrowLeft') this.prev();
    else if (e.key === 'Escape') this.close();
  }

  protected close(): void {
    void this.router.navigateByUrl('/app');
  }

  protected words(text: string): string[] {
    return text.split(' ');
  }

  protected async share(): Promise<void> {
    const st = this.stats();
    if (!st) return;
    const text = `Mi ${this.year} en ${this.org()}: ${st.tenureDays} días en el equipo, ${st.kudosReceived} kudos recibidos, ${st.kudosGiven} entregados y ${st.hours} h de aprendizaje. Nivel ${this.level()?.level} · ${this.level()?.title} ✨`;
    try {
      if (navigator.share) await navigator.share({ title: `Mi ${this.year}`, text });
      else {
        await navigator.clipboard.writeText(text);
        this.toast.show('Resumen copiado. ¡Compártelo donde quieras!');
      }
    } catch {
      // El usuario canceló el diálogo de compartir.
    }
  }
}
