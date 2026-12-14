export interface Entity {
  id: string;
}

export type EmployeeStatus = 'active' | 'onboarding' | 'leave';

export type PawnFace = 'sonriente' | 'feliz' | 'guino' | 'tranquila' | 'sorpresa';
export type PawnHair = 'ninguno' | 'flequillo' | 'mono' | 'rizos';
export type PawnGlasses = 'ninguna' | 'redondas' | 'cuadradas' | 'sol';
export type PawnHat = 'ninguno' | 'lana' | 'gorra' | 'boina' | 'fiesta' | 'lazo' | 'audifonos';
export type PawnScarf = 'ninguna' | 'lisa' | 'rayas';

/** Cómo se ve la ficha de una persona en la oficina. Todo es opcional. */
export interface PawnLook {
  face?: PawnFace;
  hair?: PawnHair;
  hairColor?: string;
  glasses?: PawnGlasses;
  hat?: PawnHat;
  hatColor?: string;
  scarf?: PawnScarf;
  scarfColor?: string;
}

export interface SocialLinks {
  facebook?: string;
  instagram?: string;
  twitter?: string;
}

/**
 * Persona de la organización. Hereda los campos del modelo `Colaborador`
 * original (nombre, apellidos, celular, correo, cargo, historial laboral,
 * estado) y los del perfil del módulo 1 (foto, fase, redes sociales).
 */
export interface Employee extends Entity {
  firstName: string;
  lastName: string;
  secondLastName?: string;
  email: string;
  phone?: string;
  photoUrl?: string;
  /** "Fase" o grupo dentro del proceso (ej. "Grupo 1"). */
  group?: string;
  workHistory?: string;
  social?: SocialLinks;
  role: string;
  department: string;
  managerId?: string | null;
  location: string;
  startDate: string;
  /** Formato MM-DD, sin año por privacidad. */
  birthday?: string;
  status: EmployeeStatus;
  skills: string[];
  bio?: string;
  /** Ficha de la oficina virtual elegida por la persona. */
  look?: PawnLook;
  /** Acceso de administrador. El rol de líder es automático: tiene personas a cargo. */
  admin?: boolean;
}

export type JobStatus = 'open' | 'paused' | 'closed';
export type WorkMode = 'Remoto' | 'Híbrido' | 'Presencial';

export interface Job extends Entity {
  title: string;
  department: string;
  location: string;
  mode: WorkMode;
  status: JobStatus;
  openedAt: string;
}

export type CandidateStage = 'applied' | 'screening' | 'interview' | 'offer' | 'hired';

export interface Candidate extends Entity {
  jobId: string;
  name: string;
  email: string;
  stage: CandidateStage;
  rating: number;
  source: string;
  appliedAt: string;
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest extends Entity {
  employeeId: string;
  policyId: string;
  from: string;
  to: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  /** Quién aprobó o rechazó (persona del directorio) y cuándo. */
  decidedBy?: string | null;
  decidedAt?: string | null;
}

/** Cambio de un dato laboral del perfil (historial para auditoría). */
export interface ProfileChange {
  id: string | number;
  /** Campo en el API: role, department, managerId, status, admin… */
  field: string;
  from: string;
  to: string;
  by: string;
  at: string;
}

export interface KeyResult {
  id: string;
  title: string;
  progress: number;
}

export type ObjectiveScope = 'company' | 'team' | 'individual';

export interface Objective extends Entity {
  title: string;
  ownerId: string;
  scope: ObjectiveScope;
  quarter: string;
  keyResults: KeyResult[];
}

export interface Kudos extends Entity {
  fromId: string;
  toId: string;
  value: string;
  message: string;
  createdAt: string;
  reactions: Record<string, number>;
}

export interface Announcement extends Entity {
  title: string;
  body: string;
  authorId: string;
  pinned: boolean;
  createdAt: string;
  reactions: Record<string, number>;
}

export interface Course extends Entity {
  title: string;
  category: string;
  hours: number;
  description: string;
  mandatory: boolean;
  createdAt: string;
}

export interface Enrollment extends Entity {
  courseId: string;
  employeeId: string;
  progress: number;
  dueDate?: string | null;
  completedAt?: string | null;
}

export interface CompanyDocument extends Entity {
  title: string;
  category: string;
  description: string;
  url?: string;
  requiresAck: boolean;
  createdAt: string;
  /** IDs de las personas que confirmaron la lectura. */
  acknowledgedBy: string[];
}

export const STAGES: { id: CandidateStage; label: string }[] = [
  { id: 'applied', label: 'Postulados' },
  { id: 'screening', label: 'Filtro' },
  { id: 'interview', label: 'Entrevista' },
  { id: 'offer', label: 'Oferta' },
  { id: 'hired', label: 'Contratados' },
];

export const fullName = (e: Pick<Employee, 'firstName' | 'lastName'> | undefined | null): string =>
  e ? `${e.firstName} ${e.lastName}`.trim() : 'Alguien';

export const legalName = (e: Employee): string =>
  [e.firstName, e.lastName, e.secondLastName].filter(Boolean).join(' ');
