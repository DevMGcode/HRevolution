# HRevolution - Plataforma Integral para la Gestión de Recursos Humanos

[🌐 Descripción](#descripción) | [🎯 Objetivo](#objetivo) | [🧩 Módulos](#módulos) | [🚀 Características Principales](#características-principales) | [🏗️ Arquitectura](#arquitectura) | [⚙️ Instalación](#instalación) | [🔗 Tecnologías](#tecnologías) | [👥 Colaboración](#colaboración)

## Descripción
HRevolution es una plataforma completa diseñada para ofrecer una gestión integral de recursos humanos y administración empresarial. Este repositorio alberga un sistema modularizado compuesto por nueve módulos interconectados, cada uno enfocado en un aspecto específico de la gestión empresarial y el desarrollo del capital humano.

Es una plataforma **multiempresa y de marca blanca**: cada organización crea su propio espacio en minutos, con su logo, sus colores, el vocabulario que usa con su gente ("Colaboradores", "Talento", "Equipo"…), sus áreas, sus valores y los módulos que necesita.

## Objetivo
El objetivo principal de HRevolution es proporcionar a las empresas una solución completa para optimizar la gestión de recursos humanos, promover la eficiencia operativa y fomentar el desarrollo integral del personal. Cada módulo se integra perfectamente para ofrecer una plataforma unificada y escalable que aborda las necesidades críticas de las organizaciones modernas en términos de administración de talento y procesos empresariales.

## Módulos

| # | Módulo | Qué resuelve |
|---|--------|--------------|
| 1 | **Personas** | Directorio vivo y perfiles (foto, fase, cargo, redes, historial laboral, habilidades y metas). |
| 2 | **Reclutamiento** | Vacantes y tablero de candidatos por etapas (arrastrar y soltar o con teclado). |
| 3 | **Ausencias** | Vacaciones, permisos e incapacidades con saldos, calendario y aprobación en un clic. |
| 4 | **Desempeño** | Objetivos y resultados clave (OKR) de empresa, equipo e individuales. |
| 5 | **Reconocimientos** | Muro de reconocimientos ligado a los valores de la empresa. |
| 6 | **Comunicados** | Noticias internas con anuncios fijados y reacciones. |
| 7 | **Formación** | Catálogo de cursos, rutas obligatorias, avance por persona y cumplimiento. |
| 8 | **Documentos** | Políticas y procedimientos con confirmación de lectura y seguimiento. |
| 9 | **Analítica** | Indicadores en vivo de todos los módulos e informes en Excel (CSV) y PDF. |

### Cómo se conectan
- Al mover un candidato a **Contratados**, la persona aparece en el directorio con estado "en incorporación" y queda inscrita en los cursos obligatorios.
- El **perfil** de cada persona muestra sus ausencias, reconocimientos, formación y documentos pendientes.
- El **inicio** reúne aprobaciones, cumpleaños, objetivo de la empresa y los pendientes personales (documentos por leer y cursos por terminar).
- Desde **Documentos** se publica un recordatorio en **Comunicados** para quienes no han confirmado la lectura.
- **Analítica** calcula plantilla, antigüedad, ausentismo, embudo de selección, alcance de los reconocimientos, salud de los OKR y cumplimiento de formación y documentos.

## Características Principales
- Modularidad flexible para adaptarse a las necesidades específicas de cada empresa: cada módulo se activa o desactiva por organización.
- Interfaz intuitiva y amigable para el usuario: modo claro/oscuro, paleta de comandos (Ctrl/⌘ + K), diseño adaptable a móvil y accesible con teclado.
- Capacidades avanzadas de seguimiento, análisis y generación de informes.
- Gestión eficiente de la información, documentación y procesos internos.
- Configuración por empresa: marca, terminología, áreas, valores y tipos de ausencia; exportable e importable en JSON.
- Funciona sin servidor (datos en el navegador) o sincronizado con el API de Django.

## Arquitectura

```
HRevolution/
├── Frontend/                 Angular 22 + Angular Material
│   └── src/app/
│       ├── core/             organización (tenant), datos, autenticación y configuración
│       ├── features/         un directorio por módulo
│       ├── layout/           menú lateral, barra superior y paleta de comandos
│       └── shared/           componentes y pipes reutilizables
└── Backend/                  Django 5.2 + Django REST Framework
    ├── Revolution/           configuración del proyecto
    ├── Inicio/               organizaciones, roles, membresías, colaboradores y autenticación
    └── talento/              reclutamiento, ausencias, desempeño, cultura, formación y documentos
```

**Multiempresa.** Cada petición al API envía el encabezado `X-Organization: <slug>`. El backend verifica que el usuario sea miembro de esa organización y filtra todas las consultas por ella, así una empresa nunca ve los datos de otra.

**Sin conexión primero.** El frontend guarda los datos en el navegador por organización y, si hay un API configurado, sincroniza cada cambio. Los identificadores se generan en el cliente (UUID) para que la interfaz responda al instante.

**Tema por empresa.** Toda la paleta se deriva del color principal de la organización con `oklch()`, y el tema de Angular Material usa esos mismos colores.

## Instalación

### Requisitos
- Node.js 22 o superior
- Python 3.12 o superior

### Frontend
```bash
cd Frontend
npm install
npm start            # http://localhost:4200
npm test             # pruebas unitarias
npm run build        # compilación de producción en dist/
```

Sin más configuración, la app funciona con los datos guardados en el navegador. Para conectarla al backend, edita `Frontend/public/app-config.json`:

```json
{
  "apiUrl": "http://localhost:8000/api",
  "platformName": "HRevolution",
  "allowSignup": true
}
```

### Backend
```bash
cd Backend
python -m venv .venv
.venv\Scripts\activate            # Windows  (en Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # ajusta la clave secreta y los orígenes permitidos
python manage.py migrate
python manage.py createsuperuser  # opcional, para el panel /admin
python manage.py runserver        # http://localhost:8000
python manage.py test             # pruebas del API
```

### Endpoints principales

| Recurso | Ruta |
|---------|------|
| Registro e inicio de sesión | `POST /api/auth/register/`, `POST /api/auth/login/` |
| Organizaciones | `/api/organizations/` |
| Personas | `/api/employees/` |
| Reclutamiento | `/api/jobs/`, `/api/candidates/` |
| Ausencias | `/api/leave-requests/` |
| Desempeño | `/api/objectives/` |
| Reconocimientos y comunicados | `/api/kudos/`, `/api/announcements/` |
| Formación | `/api/courses/`, `/api/enrollments/` |
| Documentos | `/api/documents/` |

Todas las rutas, salvo registro e inicio de sesión, requieren `Authorization: Token <token>` y `X-Organization: <slug>`.

## Tecnologías
- **Frontend**: Angular - Angular Material
- **Backend**: Django - Python

## Colaboración
### Equipo de Desarrollo
- Alex - Desarrollador Backend
- MeliiG - Desarrollador Frontend
- Johan - Desarrollador Full Stack
