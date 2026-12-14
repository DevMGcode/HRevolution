import { businessDays } from './timeoff';

describe('businessDays', () => {
  it('cuenta solo días de lunes a viernes', () => {
    // 14-dic-2026 es lunes; del lunes al domingo hay 5 días hábiles.
    expect(businessDays('2026-12-14', '2026-12-20')).toBe(5);
    expect(businessDays('2026-12-19', '2026-12-20')).toBe(0);
  });

  it('descuenta los festivos de Colombia', () => {
    // 21 al 27 de dic de 2026: el viernes 25 es Navidad → 4 días hábiles.
    expect(businessDays('2026-12-21', '2026-12-27')).toBe(4);
    // 22 al 26 de mar de 2027: San José pasa al lunes 22 y Semana Santa es jueves 25 y viernes 26.
    expect(businessDays('2027-03-22', '2027-03-26')).toBe(2);
  });

  it('devuelve 0 si el rango está invertido', () => {
    expect(businessDays('2026-12-16', '2026-12-14')).toBe(0);
  });
});
