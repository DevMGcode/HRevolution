"""Módulos de gestión del talento: reclutamiento, ausencias, desempeño y cultura."""

import uuid

from django.db import models

from Inicio.models import Colaborador, Organizacion


class ModeloOrganizacion(models.Model):
    """Base para todo dato que pertenece a una organización."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    organizacion = models.ForeignKey(Organizacion, on_delete=models.CASCADE, related_name="+")

    class Meta:
        abstract = True


class Vacante(ModeloOrganizacion):
    class Estado(models.TextChoices):
        ABIERTA = "open", "Abierta"
        PAUSADA = "paused", "Pausada"
        CERRADA = "closed", "Cerrada"

    class Modalidad(models.TextChoices):
        REMOTO = "Remoto"
        HIBRIDO = "Híbrido"
        PRESENCIAL = "Presencial"

    titulo = models.CharField(max_length=120)
    area = models.CharField(max_length=80, blank=True)
    ubicacion = models.CharField(max_length=80, blank=True)
    modalidad = models.CharField(max_length=12, choices=Modalidad.choices, default=Modalidad.HIBRIDO)
    estado = models.CharField(max_length=8, choices=Estado.choices, default=Estado.ABIERTA)
    fecha_apertura = models.DateField()

    class Meta:
        ordering = ["-fecha_apertura"]

    def __str__(self) -> str:
        return self.titulo


class Candidato(ModeloOrganizacion):
    class Etapa(models.TextChoices):
        POSTULADO = "applied", "Postulado"
        FILTRO = "screening", "Filtro"
        ENTREVISTA = "interview", "Entrevista"
        OFERTA = "offer", "Oferta"
        CONTRATADO = "hired", "Contratado"

    vacante = models.ForeignKey(Vacante, on_delete=models.CASCADE, related_name="candidatos")
    nombre = models.CharField(max_length=120)
    correo = models.EmailField(blank=True)
    etapa = models.CharField(max_length=10, choices=Etapa.choices, default=Etapa.POSTULADO)
    calificacion = models.PositiveSmallIntegerField(default=3)
    fuente = models.CharField(max_length=40, blank=True)
    fecha_postulacion = models.DateField()

    class Meta:
        ordering = ["-fecha_postulacion"]

    def __str__(self) -> str:
        return self.nombre


class SolicitudAusencia(ModeloOrganizacion):
    class Estado(models.TextChoices):
        PENDIENTE = "pending", "Pendiente"
        APROBADA = "approved", "Aprobada"
        RECHAZADA = "rejected", "Rechazada"

    colaborador = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="ausencias")
    politica = models.CharField(max_length=40)
    desde = models.DateField()
    hasta = models.DateField()
    dias = models.PositiveSmallIntegerField()
    motivo = models.TextField(blank=True)
    estado = models.CharField(max_length=8, choices=Estado.choices, default=Estado.PENDIENTE)
    creado = models.DateTimeField()
    # Quién aprobó o rechazó y cuándo: lo registra el servidor, no se envía.
    decidido_por = models.ForeignKey(
        Colaborador, on_delete=models.SET_NULL, null=True, blank=True, related_name="ausencias_decididas"
    )
    decidido = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "solicitud de ausencia"
        verbose_name_plural = "solicitudes de ausencia"
        ordering = ["-creado"]


class Objetivo(ModeloOrganizacion):
    class Alcance(models.TextChoices):
        EMPRESA = "company", "Empresa"
        EQUIPO = "team", "Equipo"
        INDIVIDUAL = "individual", "Individual"

    titulo = models.CharField(max_length=200)
    responsable = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="objetivos")
    alcance = models.CharField(max_length=10, choices=Alcance.choices, default=Alcance.INDIVIDUAL)
    trimestre = models.CharField(max_length=12)
    resultados_clave = models.JSONField(default=list)

    def __str__(self) -> str:
        return self.titulo


class Reconocimiento(ModeloOrganizacion):
    de = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="reconocimientos_dados")
    para = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="reconocimientos_recibidos")
    valor = models.CharField(max_length=60)
    mensaje = models.CharField(max_length=280)
    creado = models.DateTimeField()
    reacciones = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-creado"]


class Comunicado(ModeloOrganizacion):
    titulo = models.CharField(max_length=120)
    cuerpo = models.TextField()
    autor = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="comunicados")
    fijado = models.BooleanField(default=False)
    creado = models.DateTimeField()
    reacciones = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-fijado", "-creado"]

    def __str__(self) -> str:
        return self.titulo


# ── Formación ────────────────────────────────────────────────────────────
class Curso(ModeloOrganizacion):
    titulo = models.CharField(max_length=160)
    categoria = models.CharField(max_length=60, blank=True)
    horas = models.PositiveSmallIntegerField(default=1)
    descripcion = models.TextField(blank=True)
    obligatorio = models.BooleanField(default=False)
    creado = models.DateTimeField()

    class Meta:
        ordering = ["-obligatorio", "titulo"]

    def __str__(self) -> str:
        return self.titulo


class Inscripcion(ModeloOrganizacion):
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name="inscripciones")
    colaborador = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="inscripciones")
    avance = models.PositiveSmallIntegerField(default=0)
    fecha_limite = models.DateField(null=True, blank=True)
    completado = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "inscripción"
        verbose_name_plural = "inscripciones"
        constraints = [
            models.UniqueConstraint(fields=["curso", "colaborador"], name="inscripcion_unica_por_curso"),
        ]

    def __str__(self) -> str:
        return f"{self.colaborador} · {self.curso}"


# ── Documentos ───────────────────────────────────────────────────────────
class Documento(ModeloOrganizacion):
    titulo = models.CharField(max_length=160)
    categoria = models.CharField(max_length=60, blank=True)
    descripcion = models.TextField(blank=True)
    url = models.URLField(blank=True)
    requiere_confirmacion = models.BooleanField(default=True)
    creado = models.DateTimeField()
    leido_por = models.ManyToManyField(Colaborador, blank=True, related_name="documentos_leidos")

    class Meta:
        ordering = ["-creado"]

    def __str__(self) -> str:
        return self.titulo
