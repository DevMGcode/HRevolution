import { IndustryId, LeavePolicy, ModuleId, Terminology } from './tenant.model';

export interface IndustryPreset {
  id: IndustryId;
  name: string;
  emoji: string;
  /** Ícono (Phosphor) del sector, para la interfaz. */
  icon: string;
  primary: string;
  accent: string;
  modules: ModuleId[];
  terminology: Terminology;
  departments: string[];
  values: string[];
}

const baseLeave: LeavePolicy[] = [
  { id: 'vacation', name: 'Vacaciones', daysPerYear: 15, color: '#772bfc' },
  { id: 'personal', name: 'Día personal', daysPerYear: 3, color: '#19c3a6' },
  { id: 'sick', name: 'Incapacidad', daysPerYear: 0, color: '#f59e0b' },
  { id: 'study', name: 'Permiso de estudio', daysPerYear: 2, color: '#3b82f6' },
];

export const DEFAULT_LEAVE_POLICIES = baseLeave;

export const INDUSTRY_PRESETS: readonly IndustryPreset[] = [
  {
    id: 'tech',
    name: 'Tecnología',
    emoji: '💻',
    icon: 'laptop',
    primary: '#772bfc',
    accent: '#454bff',
    modules: ['people', 'recruitment', 'timeoff', 'performance', 'recognition', 'announcements', 'learning', 'documents', 'analytics'],
    terminology: {
      employees: 'Talento',
      employee: 'Talento',
      departments: 'Squads',
      department: 'Squad',
      manager: 'Lead',
      kudos: 'Kudos',
    },
    departments: ['Ingeniería', 'Producto', 'Diseño', 'Datos', 'People', 'Ventas'],
    values: ['Ownership', 'Aprender rápido', 'Cliente primero', 'Transparencia'],
  },
  {
    id: 'retail',
    name: 'Retail y comercio',
    emoji: '🛍️',
    icon: 'storefront',
    primary: '#e2485d',
    accent: '#f5a524',
    modules: ['people', 'recruitment', 'timeoff', 'recognition', 'announcements', 'learning', 'documents', 'analytics'],
    terminology: {
      employees: 'Colaboradores',
      employee: 'Colaborador',
      departments: 'Tiendas',
      department: 'Tienda',
      manager: 'Jefe de tienda',
      kudos: 'Aplausos',
    },
    departments: ['Tienda Centro', 'Tienda Norte', 'Bodega', 'Logística', 'Administración'],
    values: ['Servicio', 'Actitud', 'Trabajo en equipo', 'Honestidad'],
  },
  {
    id: 'health',
    name: 'Salud',
    emoji: '🩺',
    icon: 'stethoscope',
    primary: '#0ea5a4',
    accent: '#3b82f6',
    modules: ['people', 'timeoff', 'performance', 'recognition', 'announcements', 'learning', 'documents', 'analytics'],
    terminology: {
      employees: 'Personal',
      employee: 'Profesional',
      departments: 'Servicios',
      department: 'Servicio',
      manager: 'Coordinador',
      kudos: 'Reconocimientos',
    },
    departments: ['Urgencias', 'Hospitalización', 'Consulta externa', 'Laboratorio', 'Administración'],
    values: ['Humanización', 'Seguridad del paciente', 'Excelencia', 'Ética'],
  },
  {
    id: 'manufacturing',
    name: 'Manufactura',
    emoji: '🏭',
    icon: 'factory',
    primary: '#2563eb',
    accent: '#f97316',
    modules: ['people', 'recruitment', 'timeoff', 'performance', 'announcements', 'learning', 'documents', 'analytics'],
    terminology: {
      employees: 'Operarios y equipo',
      employee: 'Colaborador',
      departments: 'Plantas',
      department: 'Planta',
      manager: 'Supervisor',
      kudos: 'Reconocimientos',
    },
    departments: ['Producción', 'Calidad', 'Mantenimiento', 'SST', 'Compras', 'Administración'],
    values: ['Seguridad primero', 'Calidad', 'Mejora continua', 'Compromiso'],
  },
  {
    id: 'education',
    name: 'Educación',
    emoji: '🎓',
    icon: 'graduation',
    primary: '#7c3aed',
    accent: '#ec4899',
    modules: ['people', 'timeoff', 'performance', 'recognition', 'announcements', 'learning', 'documents', 'analytics'],
    terminology: {
      employees: 'Comunidad',
      employee: 'Docente',
      departments: 'Facultades',
      department: 'Facultad',
      manager: 'Director',
      kudos: 'Reconocimientos',
    },
    departments: ['Primaria', 'Secundaria', 'Bienestar', 'Admisiones', 'Administración'],
    values: ['Vocación', 'Respeto', 'Innovación pedagógica', 'Inclusión'],
  },
  {
    id: 'services',
    name: 'Servicios profesionales',
    emoji: '🤝',
    icon: 'handshake',
    primary: '#0f766e',
    accent: '#a855f7',
    modules: ['people', 'recruitment', 'timeoff', 'performance', 'recognition', 'announcements', 'learning', 'documents', 'analytics'],
    terminology: {
      employees: 'Colaboradores',
      employee: 'Colaborador',
      departments: 'Áreas',
      department: 'Área',
      manager: 'Líder',
      kudos: 'Reconocimientos',
    },
    departments: ['Consultoría', 'Finanzas', 'Comercial', 'Talento Humano', 'Operaciones'],
    values: ['Confianza', 'Rigor', 'Colaboración', 'Impacto'],
  },
];

export const presetById = (id: IndustryId): IndustryPreset =>
  INDUSTRY_PRESETS.find((p) => p.id === id) ?? INDUSTRY_PRESETS[0];
