import { TenantConfig } from '../tenant/tenant.model';
import { uid } from '../storage';
import {
  Announcement,
  Candidate,
  CompanyDocument,
  Course,
  Employee,
  Enrollment,
  Job,
  Kudos,
  LeaveRequest,
  Objective,
} from './models';

/**
 * Datos de ejemplo generados a partir de la configuración de la empresa
 * (sus áreas, valores y vocabulario), para que la demo se sienta propia.
 */

const FIRST = ['Valentina', 'Santiago', 'Camila', 'Mateo', 'Isabella', 'Sebastián', 'Mariana', 'Nicolás', 'Daniela', 'Samuel', 'Laura', 'Tomás', 'Sara', 'Andrés', 'Lucía', 'Felipe'];
const LAST = ['Restrepo', 'Gómez', 'Herrera', 'Castaño', 'Ramírez', 'Ospina', 'Vargas', 'Muñoz', 'Rojas', 'Cárdenas', 'Mejía', 'Salazar', 'Arango', 'Pineda', 'Quintero', 'Duque'];
const ROLES = ['Analista', 'Especialista', 'Coordinador(a)', 'Líder', 'Asistente', 'Profesional senior'];
const CITIES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Remoto'];
const SKILLS = ['Comunicación', 'Liderazgo', 'Excel', 'Atención al cliente', 'Análisis de datos', 'Negociación', 'Python', 'Gestión de proyectos', 'Inglés B2', 'Diseño', 'SQL', 'Primeros auxilios'];

const daysFromNow = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const isoDaysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(9 + (n % 8), (n * 7) % 60);
  return d.toISOString();
};

const pick = <T>(list: readonly T[], i: number): T => list[i % list.length];

export function buildDemoData(tenant: TenantConfig) {
  const depts = tenant.departments.length ? tenant.departments : ['General'];
  const today = new Date();

  const employees: Employee[] = FIRST.map((first, i) => {
    const birthday = new Date(today);
    birthday.setDate(today.getDate() + i * 9 - 4);
    return {
      id: uid(),
      firstName: first,
      lastName: pick(LAST, i * 3 + 1),
      email: `${first.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}.${pick(LAST, i * 3 + 1).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}@${tenant.slug}.co`,
      phone: `+57 3${String(10 + i).padStart(2, '0')} ${String(400 + i * 13).slice(0, 3)} ${String(1000 + i * 271).slice(0, 4)}`,
      role: i < depts.length ? `${tenant.terminology.manager} de ${pick(depts, i)}` : `${pick(ROLES, i)} de ${pick(depts, i)}`,
      department: pick(depts, i),
      managerId: null,
      location: pick(CITIES, i),
      startDate: daysFromNow(-(i * 97 + 12)),
      birthday: `${String(birthday.getMonth() + 1).padStart(2, '0')}-${String(birthday.getDate()).padStart(2, '0')}`,
      status: i === 3 ? 'leave' : i > 13 ? 'onboarding' : 'active',
      skills: [pick(SKILLS, i), pick(SKILLS, i + 4), pick(SKILLS, i + 7)],
      bio: `Hace parte de ${pick(depts, i)} y le apasiona construir equipos que disfrutan lo que hacen.`,
      secondLastName: pick(LAST, i * 5 + 2),
      group: `Grupo ${(i % 3) + 1}`,
      workHistory: `${2 + (i % 6)} años de experiencia previa en ${pick(depts, i + 1).toLowerCase()}.`,
      photoUrl: i === 0 ? 'img/developer.webp' : undefined,
      social: i % 2 === 0 ? { instagram: 'https://www.instagram.com/', facebook: 'https://www.facebook.com/' } : { twitter: 'https://x.com/' },
    };
  });

  // Asignar líderes: los primeros N son líderes de cada área.
  employees.forEach((e, i) => {
    if (i >= depts.length) {
      const lead = employees.find((x, j) => j < depts.length && x.department === e.department);
      e.managerId = lead?.id ?? null;
    }
  });
  // La persona de ejemplo que usa la app (la última) administra el espacio.
  employees[employees.length - 1].admin = true;

  const jobs: Job[] = [
    { title: `${pick(ROLES, 1)} de ${pick(depts, 0)}`, mode: 'Híbrido' as const, status: 'open' as const },
    { title: `${pick(ROLES, 5)} de ${pick(depts, 1)}`, mode: 'Remoto' as const, status: 'open' as const },
    { title: `${pick(ROLES, 4)} de ${pick(depts, 2)}`, mode: 'Presencial' as const, status: 'paused' as const },
  ].map((j, i) => ({
    id: uid(),
    title: j.title,
    department: pick(depts, i),
    location: pick(CITIES, i),
    mode: j.mode,
    status: j.status,
    openedAt: daysFromNow(-(i * 11 + 5)),
  }));

  const candidateNames = ['Juliana Ortiz', 'Esteban Morales', 'Paula Zapata', 'Diego Londoño', 'Manuela Rincón', 'Alejandro Patiño', 'Natalia Giraldo', 'Kevin Torres', 'Sofía Bermúdez', 'Ricardo Lozano'];
  const stages = ['applied', 'applied', 'screening', 'screening', 'interview', 'interview', 'offer', 'hired', 'applied', 'screening'] as const;
  const sources = ['LinkedIn', 'Referido', 'Portal de empleo', 'Sitio web'];
  const candidates: Candidate[] = candidateNames.map((name, i) => ({
    id: uid(),
    jobId: jobs[i % 2].id,
    name,
    email: `${name.split(' ')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}@correo.com`,
    stage: stages[i],
    rating: (i % 5) + 1,
    source: pick(sources, i),
    appliedAt: daysFromNow(-(i * 2 + 1)),
  }));

  const policies = tenant.leavePolicies;
  const leaves: LeaveRequest[] = [
    { e: 3, p: 0, from: -2, len: 5, status: 'approved' as const, reason: 'Viaje familiar' },
    { e: 5, p: 1, from: 6, len: 1, status: 'pending' as const, reason: 'Trámite personal' },
    { e: 8, p: 0, from: 14, len: 10, status: 'pending' as const, reason: 'Vacaciones de mitad de año' },
    { e: 10, p: 3, from: 3, len: 2, status: 'pending' as const, reason: 'Examen de posgrado' },
    { e: 1, p: 2, from: -20, len: 3, status: 'approved' as const, reason: 'Incapacidad médica' },
    { e: 12, p: 0, from: -40, len: 5, status: 'rejected' as const, reason: 'Puente festivo' },
  ].map((l, i) => ({
    id: uid(),
    employeeId: employees[l.e].id,
    policyId: pick(policies, l.p).id,
    from: daysFromNow(l.from),
    to: daysFromNow(l.from + l.len - 1),
    days: l.len,
    reason: l.reason,
    status: l.status,
    createdAt: isoDaysAgo(i + 1),
  }));

  const quarter = `T${Math.floor(today.getMonth() / 3) + 1} ${today.getFullYear()}`;
  const objectives: Objective[] = [
    {
      title: `Hacer de ${tenant.name} el mejor lugar para trabajar`,
      scope: 'company' as const,
      owner: 0,
      krs: [['Alcanzar eNPS de +40', 62], ['Reducir rotación voluntaria al 8 %', 45], ['100 % de líderes con 1:1 quincenales', 80]],
    },
    {
      title: `Acelerar la contratación en ${pick(depts, 0)}`,
      scope: 'team' as const,
      owner: 1,
      krs: [['Tiempo de contratación < 30 días', 70], ['Cubrir 5 vacantes críticas', 40]],
    },
    {
      title: 'Crecer profesionalmente este trimestre',
      scope: 'individual' as const,
      owner: employees.length - 1,
      krs: [['Completar certificación', 30], ['Liderar un proyecto transversal', 55]],
    },
  ].map((o) => ({
    id: uid(),
    title: o.title,
    ownerId: employees[o.owner].id,
    scope: o.scope,
    quarter,
    keyResults: o.krs.map(([title, progress]) => ({ id: uid(), title: title as string, progress: progress as number })),
  }));

  const values = tenant.values.length ? tenant.values : ['Trabajo en equipo'];
  const kudosMessages = [
    'Gracias por quedarte hasta resolver el problema del cliente. ¡Eres crack!',
    'Tu presentación de resultados fue clarísima, todo el equipo aprendió.',
    'Siempre dispuesta a ayudar a quien llega nuevo. Así se construye cultura.',
    'Lideraste el cambio sin que nadie se quedara atrás. Gracias.',
    'Encontraste una mejora que nos ahorra horas cada semana.',
  ];
  const kudos: Kudos[] = kudosMessages.map((message, i) => ({
    id: uid(),
    fromId: employees[(i * 3 + 2) % employees.length].id,
    toId: employees[(i * 5 + 1) % employees.length].id,
    value: pick(values, i),
    message,
    createdAt: isoDaysAgo(i * 2),
    reactions: { '🎉': 3 + i, '❤️': 5 - i, '👏': i * 2 },
  }));

  const announcements: Announcement[] = [
    {
      title: `¡Bienvenidos a la nueva casa digital de ${tenant.name}!`,
      body: 'Desde hoy todo lo relacionado con personas vive aquí: solicitudes, reconocimientos, objetivos y noticias. Explora, personaliza y cuéntanos qué te gustaría ver.',
      pinned: true,
    },
    {
      title: 'Jornada de bienestar el próximo viernes',
      body: 'Tendremos pausas activas, tamizaje de salud y una sorpresa al final del día. Inscríbete con tu líder.',
      pinned: false,
    },
    {
      title: `Damos la bienvenida a ${employees.length - 14 > 0 ? employees.length - 14 : 2} nuevas personas`,
      body: 'Esta semana se unen nuevos integrantes a la familia. Salúdalos y hazlos sentir en casa.',
      pinned: false,
    },
  ].map((a, i) => ({
    id: uid(),
    ...a,
    authorId: employees[i].id,
    createdAt: isoDaysAgo(i * 3),
    reactions: { '👍': 8 - i * 2, '🎉': 4 + i },
  }));

  const courses: Course[] = [
    { title: 'Inducción corporativa', category: 'Inducción', hours: 4, mandatory: true, description: `Historia, valores y forma de trabajar en ${tenant.name}.` },
    { title: 'Seguridad y salud en el trabajo', category: 'Cumplimiento', hours: 6, mandatory: true, description: 'Prevención de riesgos, pausas activas y plan de emergencias.' },
    { title: 'Liderazgo que inspira', category: 'Liderazgo', hours: 12, mandatory: false, description: 'Conversaciones 1:1, feedback y desarrollo de equipos.' },
    { title: 'Excel para el día a día', category: 'Habilidades digitales', hours: 8, mandatory: false, description: 'Tablas dinámicas, fórmulas clave y tableros simples.' },
    { title: 'Comunicación asertiva', category: 'Habilidades blandas', hours: 5, mandatory: false, description: 'Escucha activa, acuerdos y manejo de conflictos.' },
  ].map((c, i) => ({ id: uid(), ...c, createdAt: isoDaysAgo(60 - i * 7) }));

  const enrollments: Enrollment[] = [];
  employees.forEach((e, i) => {
    const induction = e.status === 'onboarding' ? (i * 17) % 60 : 100;
    enrollments.push({ id: uid(), courseId: courses[0].id, employeeId: e.id, progress: induction, dueDate: daysFromNow(15), completedAt: induction === 100 ? isoDaysAgo(30 + i) : null });
    const sst = (i * 23) % 101;
    enrollments.push({ id: uid(), courseId: courses[1].id, employeeId: e.id, progress: sst, dueDate: daysFromNow(10 + i), completedAt: sst === 100 ? isoDaysAgo(i) : null });
    if (i < depts.length) {
      enrollments.push({ id: uid(), courseId: courses[2].id, employeeId: e.id, progress: (i * 31) % 100, dueDate: null, completedAt: null });
    }
    if (i % 3 === 0) {
      enrollments.push({ id: uid(), courseId: courses[3 + (i % 2)].id, employeeId: e.id, progress: 100, dueDate: null, completedAt: isoDaysAgo(i * 3) });
    }
  });

  const ackAll = employees.map((e) => e.id);
  const documents: CompanyDocument[] = [
    { title: 'Reglamento interno de trabajo', category: 'Políticas', description: 'Derechos, deberes, horarios y procedimientos disciplinarios.', requiresAck: true, acks: ackAll.slice(0, 12) },
    { title: 'Política de tratamiento de datos personales', category: 'Cumplimiento', description: 'Cómo protegemos la información de colaboradores y clientes (Ley 1581).', requiresAck: true, acks: ackAll.slice(0, 9) },
    { title: 'Política de trabajo híbrido', category: 'Políticas', description: 'Días presenciales, herramientas y acuerdos de disponibilidad.', requiresAck: true, acks: ackAll.slice(2, 15) },
    { title: 'Manual de marca', category: 'Recursos', description: 'Logo, colores y tono de comunicación.', requiresAck: false, acks: [] },
  ].map((d, i) => ({
    id: uid(),
    title: d.title,
    category: d.category,
    description: d.description,
    requiresAck: d.requiresAck,
    acknowledgedBy: d.acks,
    createdAt: isoDaysAgo(40 - i * 9),
  }));

  return { employees, jobs, candidates, leaves, objectives, kudos, announcements, courses, enrollments, documents };
}
