import { colombianHolidays } from './holidays';

describe('colombianHolidays', () => {
  it('calcula los 18 festivos de 2026 (fijos, trasladados a lunes y de Pascua)', () => {
    expect([...colombianHolidays(2026)].sort()).toEqual([
      '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01',
      '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07',
      '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25',
    ]);
  });

  it('funciona para otros años (Pascua 2027: 28 de marzo)', () => {
    const h = colombianHolidays(2027);
    expect(h.has('2027-03-25')).toBe(true); // Jueves Santo
    expect(h.has('2027-01-11')).toBe(true); // Reyes, trasladado al lunes
    expect(h.size).toBe(18);
  });
});
