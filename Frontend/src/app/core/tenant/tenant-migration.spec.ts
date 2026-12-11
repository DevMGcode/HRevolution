import { TENANT_SCHEMA_VERSION, migrateTenant } from './tenant.service';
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
