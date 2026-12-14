import { storage } from '../storage';
import { TENANT_SCHEMA_VERSION, migrateTenant, renameLegacyDemo } from './tenant.service';
import { TenantConfig } from './tenant.model';

const base = { id: 'org_1', name: 'Acme', modules: ['people', 'timeoff'] } as TenantConfig;

describe('migrateTenant', () => {
  it('agrega una sola vez los módulos nuevos a espacios antiguos', () => {
    const migrated = migrateTenant(base);
    expect(migrated.modules).toEqual(['people', 'timeoff', 'learning', 'documents', 'analytics']);
    expect(migrated.schemaVersion).toBe(TENANT_SCHEMA_VERSION);
  });

  it('respeta la decisión de espacios ya migrados', () => {
    const current = { ...base, schemaVersion: TENANT_SCHEMA_VERSION };
    expect(migrateTenant(current)).toBe(current);
  });
});

describe('renameLegacyDemo', () => {
  it('cambia el nombre de ejemplo antiguo y los correos del directorio', () => {
    const demo = {
      ...base,
      id: 'org_demo',
      name: 'Nébula Labs',
      slug: 'nebula-labs',
      tagline: 'El lugar donde el equipo de Nébula Labs crece',
      demo: true,
    } as TenantConfig;
    storage.set('hrv.data.org_demo.employees', [
      { email: 'ana.ruiz@nebula-labs.co' },
      { email: 'otra@gmail.com' },
    ]);
    storage.set('hrv.data.org_demo.announcements', [
      { title: '¡Bienvenidos a la nueva casa digital de Nébula Labs!' },
    ]);
    const renamed = renameLegacyDemo(demo);
    expect(storage.get('hrv.data.org_demo.announcements', [])).toEqual([
      { title: '¡Bienvenidos a la nueva casa digital de Prisma Digital!' },
    ]);
    expect(renamed.name).toBe('Prisma Digital');
    expect(renamed.slug).toBe('prisma-digital');
    expect(renamed.tagline).toBe('El lugar donde el equipo de Prisma Digital crece');
    expect(renameLegacyDemo(renamed)).toBe(renamed);
    expect(storage.get('hrv.data.org_demo.employees', [])).toEqual([
      { email: 'ana.ruiz@prisma-digital.co' },
      { email: 'otra@gmail.com' },
    ]);
  });

  it('no toca espacios reales aunque se llamen igual', () => {
    const real = { ...base, name: 'Nébula Labs', slug: 'nebula-labs', demo: false } as TenantConfig;
    expect(renameLegacyDemo(real)).toBe(real);
  });
});
