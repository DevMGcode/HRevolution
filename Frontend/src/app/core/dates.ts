/**
 * Fecha "AAAA-MM-DD" en la hora local de quien usa la app.
 * Con toISOString() se usaría UTC: en Colombia, desde las 7 p. m. ya sería mañana.
 */
export function localIsoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
