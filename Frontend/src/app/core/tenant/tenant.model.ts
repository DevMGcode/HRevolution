/**
 * Configuración de una organización (tenant).
 * Todo lo que cambia entre empresas vive aquí: marca, módulos activos,
 * vocabulario y datos de referencia. La UI nunca debe tener estos valores
 * codificados de forma fija.
 */

export type ModuleId =
  | 'people'
  | 'recruitment'
  | 'timeoff'
  | 'performance'
  | 'recognition'
  | 'announcements'
  | 'learning'
  | 'documents'
  | 'analytics';

export type IndustryId = 'tech' | 'retail' | 'health' | 'manufacturing' | 'education' | 'services';

export type ThemeMode = 'light' | 'dark' | 'system';

export type Density = 'comfortable' | 'compact';

export interface Terminology {
  /** Cómo llama la empresa a su gente: "Colaboradores", "Talento", "Equipo"... */
  employees: string;
  employee: string;
  /** "Áreas", "Departamentos", "Tribus"... */
  departments: string;
  department: string;
  /** "Líder", "Jefe", "Manager"... */
  manager: string;
  /** "Reconocimientos", "Kudos", "Aplausos"... */
  kudos: string;
}

export interface Branding {
  primary: string;
  accent: string;
  /** Logo opcional como data URL o URL pública. */
  logoUrl?: string;
  /** Radio base de la interfaz (px) para estilos más suaves o más rectos. */
  radius: number;
}

export interface LeavePolicy {
  id: string;
  name: string;
  daysPerYear: number;
  color: string;
}

export interface TenantConfig {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  industry: IndustryId;
  country: string;
  locale: string;
  currency: string;
  size: string;
  branding: Branding;
  modules: ModuleId[];
  terminology: Terminology;
  departments: string[];
  values: string[];
  leavePolicies: LeavePolicy[];
  createdAt: string;
  /** Versión del esquema con que se guardó (ver TENANT_SCHEMA_VERSION). */
  schemaVersion?: number;
  /** Espacio de prueba con datos de ejemplo: nunca se mezcla con la cuenta real. */
  demo?: boolean;
  /** Correo de la cuenta dueña del espacio: cada cuenta ve solo los suyos. */
  owner?: string;
}

export interface UserPreferences {
  theme: ThemeMode;
  density: Density;
  sidebarCollapsed: boolean;
}
