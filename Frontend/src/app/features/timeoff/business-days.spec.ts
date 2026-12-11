import { businessDays } from './timeoff';

describe('businessDays', () => {
  it('cuenta solo días de lunes a viernes', () => {
    // 14-dic-2026 es lunes; del lunes al domingo hay 5 días hábiles.
    expect(businessDays('2026-12-14', '2026-12-20')).toBe(5);
    expect(businessDays('2026-12-19', '2026-12-20')).toBe(0);
  });

  it('devuelve 0 si el rango está invertido', () => {
    expect(businessDays('2026-12-16', '2026-12-14')).toBe(0);
  });
});
