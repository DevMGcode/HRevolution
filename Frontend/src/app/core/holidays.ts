import { localIsoDate } from './dates';

/**
 * Festivos de Colombia (Ley 51 de 1983, "Ley Emiliani").
 *  - Fijos: se celebran el mismo día.
 *  - Trasladables: pasan al lunes siguiente si no caen en lunes.
 *  - Religiosos móviles: dependen de la Pascua; algunos también se trasladan.
 * Se calculan para cualquier año, sin tablas que haya que actualizar.
 */
const FIXED: [number, number][] = [
  [1, 1], // Año Nuevo
  [5, 1], // Día del Trabajo
  [7, 20], // Independencia
  [8, 7], // Batalla de Boyacá
  [12, 8], // Inmaculada Concepción
  [12, 25], // Navidad
];

const MOVED_TO_MONDAY: [number, number][] = [
  [1, 6], // Reyes Magos
  [3, 19], // San José
  [6, 29], // San Pedro y San Pablo
  [8, 15], // Asunción de la Virgen
  [10, 12], // Día de la Raza
  [11, 1], // Todos los Santos
  [11, 11], // Independencia de Cartagena
];

/** Días después del Domingo de Pascua; los marcados con true se trasladan a lunes. */
const FROM_EASTER: [number, boolean][] = [
  [-3, false], // Jueves Santo
  [-2, false], // Viernes Santo
  [39, true], // Ascensión del Señor
  [60, true], // Corpus Christi
  [68, true], // Sagrado Corazón
];

const cache = new Map<number, Set<string>>();

export function colombianHolidays(year: number): Set<string> {
  const cached = cache.get(year);
  if (cached) return cached;
  const days = new Set<string>();
  for (const [m, d] of FIXED) days.add(localIsoDate(new Date(year, m - 1, d)));
  for (const [m, d] of MOVED_TO_MONDAY) days.add(localIsoDate(nextMonday(new Date(year, m - 1, d))));
  const easter = easterSunday(year);
  for (const [offset, move] of FROM_EASTER) {
    const d = new Date(easter);
    d.setDate(d.getDate() + offset);
    days.add(localIsoDate(move ? nextMonday(d) : d));
  }
  cache.set(year, days);
  return days;
}

export function isHoliday(iso: string): boolean {
  return colombianHolidays(Number(iso.slice(0, 4))).has(iso);
}

/** Lunes, o el lunes siguiente. */
function nextMonday(d: Date): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + ((8 - out.getDay()) % 7));
  return out;
}

/** Domingo de Pascua (algoritmo anónimo gregoriano / Meeus). */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}
