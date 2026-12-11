import { ModuleId } from './tenant.model';

export interface ModuleDefinition {
  id: ModuleId;
  name: string;
  description: string;
  icon: string;
  route: string;
  /** Módulos disponibles hoy en la plataforma; el resto aparece como "próximamente". */
  available: boolean;
  category: 'core' | 'talent' | 'culture' | 'insights';
}

export const MODULE_CATALOG: readonly ModuleDefinition[] = [
  {
    id: 'people',
    name: 'Personas',
    description: 'Directorio vivo, perfiles, organigrama y datos de cada colaborador.',
    icon: 'users',
    route: '/app/personas',
    available: true,
    category: 'core',
  },
  {
    id: 'recruitment',
    name: 'Reclutamiento',
    description: 'Vacantes y pipeline de candidatos con tablero visual de arrastrar y soltar.',
    icon: 'briefcase',
    route: '/app/reclutamiento',
    available: true,
    category: 'talent',
  },
  {
    id: 'timeoff',
    name: 'Ausencias',
    description: 'Vacaciones, permisos e incapacidades con aprobación en un clic.',
    icon: 'calendar',
    route: '/app/ausencias',
    available: true,
    category: 'core',
  },
  {
    id: 'performance',
    name: 'Desempeño',
    description: 'Objetivos y resultados clave (OKR) con seguimiento de progreso.',
    icon: 'target',
    route: '/app/desempeno',
    available: true,
    category: 'talent',
  },
  {
    id: 'recognition',
    name: 'Reconocimientos',
    description: 'Muro de reconocimientos ligado a los valores de la empresa.',
    icon: 'sparkles',
    route: '/app/reconocimientos',
    available: true,
    category: 'culture',
  },
  {
    id: 'announcements',
    name: 'Comunicados',
    description: 'Noticias internas, anuncios fijados y reacciones del equipo.',
    icon: 'megaphone',
    route: '/app/comunicados',
    available: true,
    category: 'culture',
  },
  {
    id: 'learning',
    name: 'Formación',
    description: 'Rutas de aprendizaje, cursos y certificaciones.',
    icon: 'graduation',
    route: '/app/formacion',
    available: true,
    category: 'talent',
  },
  {
    id: 'documents',
    name: 'Documentos',
    description: 'Políticas y reglamentos con confirmación de lectura y seguimiento de cumplimiento.',
    icon: 'file',
    route: '/app/documentos',
    available: true,
    category: 'core',
  },
  {
    id: 'analytics',
    name: 'Analítica',
    description: 'Headcount, rotación, ausentismo, embudo de selección y cultura en tiempo real.',
    icon: 'chart',
    route: '/app/analitica',
    available: true,
    category: 'insights',
  },
];

export const moduleById = (id: ModuleId): ModuleDefinition =>
  MODULE_CATALOG.find((m) => m.id === id)!;
