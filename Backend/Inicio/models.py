"""
Modelos base de HRevolution: organizaciones (tenants), roles, membresías y
colaboradores.

`Colaborador` y `Rol` provienen del modelo inicial del equipo. Se conservan
sus campos (nombre, apellidos, celular, correo, cargo, historial laboral,
estado y rol) y se amplían para que cada empresa tenga sus propios datos.
"""

import secrets
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone


def _org_id() -> str:
    return f"org_{uuid.uuid4().hex}"


def _default_branding() -> dict:
    return {"primary": "#772bfc", "accent": "#454bff", "radius": 16}


class Organizacion(models.Model):
    """Una empresa que usa la plataforma. Toda la personalización vive aquí."""

    id = models.CharField(primary_key=True, max_length=64, default=_org_id, editable=False)
    nombre = models.CharField(max_length=120)
    slug = models.SlugField(max_length=60, unique=True)
    eslogan = models.CharField(max_length=200, blank=True)
    sector = models.CharField(max_length=30, default="services")
    pais = models.CharField(max_length=60, default="Colombia")
    idioma = models.CharField(max_length=10, default="es-CO")
    moneda = models.CharField(max_length=3, default="COP")
    tamano = models.CharField(max_length=20, blank=True)
    marca = models.JSONField(default=_default_branding)
    modulos = models.JSONField(default=list)
    terminologia = models.JSONField(default=dict)
    areas = models.JSONField(default=list)
    valores = models.JSONField(default=list)
    politicas_ausencia = models.JSONField(default=list)
    creado = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "organización"
        verbose_name_plural = "organizaciones"
        ordering = ["nombre"]

    def __str__(self) -> str:
        return self.nombre


class Rol(models.Model):
    """Rol dentro de una organización (Administrador, Líder, Colaborador...)."""

    organizacion = models.ForeignKey(Organizacion, on_delete=models.CASCADE, related_name="roles")
    nombre = models.CharField(max_length=50)
    es_administrador = models.BooleanField(
        default=False, help_text="Puede cambiar la configuración de la organización."
    )

    class Meta:
        verbose_name = "rol"
        verbose_name_plural = "roles"
        constraints = [
            models.UniqueConstraint(fields=["organizacion", "nombre"], name="rol_unico_por_organizacion")
        ]

    def __str__(self) -> str:
        return f"{self.nombre} · {self.organizacion}"


class Membresia(models.Model):
    """Relaciona una cuenta de usuario con las organizaciones a las que pertenece."""

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="membresias")
    organizacion = models.ForeignKey(Organizacion, on_delete=models.CASCADE, related_name="membresias")
    rol = models.ForeignKey(Rol, on_delete=models.PROTECT, related_name="membresias")
    creado = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "membresía"
        verbose_name_plural = "membresías"
        constraints = [
            models.UniqueConstraint(fields=["usuario", "organizacion"], name="membresia_unica")
        ]

    def __str__(self) -> str:
        return f"{self.usuario} en {self.organizacion} ({self.rol.nombre})"


class Colaborador(models.Model):
    """Persona que hace parte de una organización."""

    class Estado(models.TextChoices):
        ACTIVO = "active", "Activo"
        INGRESO = "onboarding", "En ingreso"
        LICENCIA = "leave", "De licencia"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    organizacion = models.ForeignKey(Organizacion, on_delete=models.CASCADE, related_name="colaboradores")
    usuario = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="colaborador"
    )
    # Campos del modelo original
    nombre = models.CharField(max_length=50)
    primer_apellido = models.CharField(max_length=50)
    segundo_apellido = models.CharField(max_length=50, blank=True)
    celular = models.CharField(max_length=20, blank=True)
    correo = models.EmailField(max_length=120)
    cargo = models.CharField(max_length=80)
    historial_laboral = models.TextField(blank=True)
    estado = models.CharField(max_length=12, choices=Estado.choices, default=Estado.ACTIVO)
    # Antes era OneToOne y clave primaria (un rol = un colaborador). Ahora
    # varios colaboradores pueden compartir rol.
    rol = models.ForeignKey(Rol, null=True, blank=True, on_delete=models.SET_NULL, related_name="colaboradores")
    # Campos del perfil (Módulo 1) y del directorio
    area = models.CharField(max_length=80, blank=True)
    lider = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="equipo")
    ubicacion = models.CharField(max_length=80, blank=True)
    fecha_ingreso = models.DateField(null=True, blank=True)
    cumpleanos = models.CharField(max_length=5, blank=True, help_text="Formato MM-DD")
    fase = models.CharField(max_length=40, blank=True)
    foto = models.TextField(blank=True, help_text="URL o data URL de la foto")
    habilidades = models.JSONField(default=list, blank=True)
    redes = models.JSONField(default=dict, blank=True)
    biografia = models.TextField(blank=True)
    ficha = models.JSONField(default=dict, blank=True, help_text="Ficha de la oficina virtual (expresión y accesorios)")

    class Meta:
        verbose_name = "colaborador"
        verbose_name_plural = "colaboradores"
        ordering = ["nombre", "primer_apellido"]
        constraints = [
            models.UniqueConstraint(fields=["organizacion", "correo"], name="correo_unico_por_organizacion")
        ]

    def __str__(self) -> str:
        return " ".join(filter(None, [self.nombre, self.primer_apellido, self.segundo_apellido]))


def _token() -> str:
    return secrets.token_urlsafe(24)


class Invitacion(models.Model):
    """
    Enlace para que una persona del directorio cree su cuenta y entre a la
    organización. El administrador lo comparte; quien lo abre debe usar el
    mismo correo que tiene en el directorio.
    """

    VIGENCIA = timedelta(days=14)

    token = models.CharField(primary_key=True, max_length=64, default=_token, editable=False)
    organizacion = models.ForeignKey(Organizacion, on_delete=models.CASCADE, related_name="invitaciones")
    colaborador = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="invitaciones")
    creado = models.DateTimeField(auto_now_add=True)
    aceptada = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "invitación"
        verbose_name_plural = "invitaciones"

    @property
    def vencida(self) -> bool:
        return self.aceptada is None and timezone.now() > self.creado + self.VIGENCIA

    def __str__(self) -> str:
        return f"Invitación de {self.colaborador} a {self.organizacion}"


class Cambio(models.Model):
    """
    Historial de un perfil: quién cambió qué dato laboral y cuándo (cargo,
    área, líder, estado, acceso...). Sirve a Gestión Humana para auditar.
    """

    organizacion = models.ForeignKey(Organizacion, on_delete=models.CASCADE, related_name="cambios")
    colaborador = models.ForeignKey(Colaborador, on_delete=models.CASCADE, related_name="historial")
    autor = models.ForeignKey(
        Colaborador, null=True, blank=True, on_delete=models.SET_NULL, related_name="cambios_hechos"
    )
    campo = models.CharField(max_length=40)
    antes = models.TextField(blank=True)
    despues = models.TextField(blank=True)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "cambio de perfil"
        verbose_name_plural = "historial de perfiles"
        ordering = ["-fecha", "-id"]

    def __str__(self) -> str:
        return f"{self.colaborador}: {self.campo}"


class Consentimiento(models.Model):
    """Aceptación de la política de tratamiento de datos (Ley 1581 de 2012)."""

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="consentimientos")
    version = models.CharField(max_length=20)
    aceptado = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "consentimiento de datos"
        verbose_name_plural = "consentimientos de datos"

    def __str__(self) -> str:
        return f"{self.usuario} · política {self.version}"
