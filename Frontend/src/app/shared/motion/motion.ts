/** Utilidades de movimiento: respetan "reducir movimiento" del sistema. */

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Vibración corta en celulares compatibles (confirmaciones importantes). */
export function haptic(pattern: number | number[] = 12): void {
  if (prefersReducedMotion()) return;
  // El navegador bloquea la vibración hasta que la persona interactúa con la página.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* sin soporte */
  }
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  life: number;
}

/**
 * Celebración con confeti en un canvas temporal (sin dependencias).
 * Usa los colores de la marca de la empresa y se elimina al terminar.
 */
export function celebrate(origin?: { x: number; y: number }): void {
  if (prefersReducedMotion() || typeof document === 'undefined') return;
  const css = getComputedStyle(document.documentElement);
  const colors = [
    css.getPropertyValue('--brand').trim() || '#772bfc',
    css.getPropertyValue('--accent').trim() || '#454bff',
    '#ffc94d',
    '#3ddc97',
    '#ff6b9a',
  ];
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
    zIndex: '9999',
  });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const ox = origin?.x ?? innerWidth / 2;
  const oy = origin?.y ?? innerHeight / 3;
  const count = innerWidth < 640 ? 70 : 120;
  const pieces: Piece[] = Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 4 + Math.random() * 7;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      size: 5 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1,
    };
  });

  const step = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of pieces) {
      if (p.life <= 0) continue;
      alive++;
      p.vy += 0.22;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= 0.009;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (alive && pieces.some((p) => p.y < innerHeight + 20 && p.life > 0)) requestAnimationFrame(step);
    else canvas.remove();
  };
  requestAnimationFrame(step);
}
