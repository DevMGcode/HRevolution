export interface Entity {
  id: string;
}

export type EmployeeStatus = 'active' | 'onboarding' | 'leave';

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
