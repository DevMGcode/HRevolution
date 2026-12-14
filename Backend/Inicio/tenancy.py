"""
Aislamiento multiempresa.

Cada petición al API indica la organización con el encabezado
`X-Organization: <slug>`. Aquí se resuelve, se verifica que el usuario sea
miembro y se filtran todas las consultas por esa organización, de modo que
una empresa nunca pueda ver ni modificar datos de otra.
"""

from functools import cached_property

from rest_framework import permissions, serializers, viewsets
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from .models import Colaborador, Membresia, Organizacion

HEADER = "HTTP_X_ORGANIZATION"


def membresia_de(request) -> Membresia:
    """Devuelve la membresía del usuario en la organización del encabezado."""
    cached = getattr(request, "_membresia", None)
    if cached is not None:
        return cached

    slug = request.META.get(HEADER, "").strip()
    if not slug:
        raise ValidationError({"detail": "Falta el encabezado X-Organization con el slug de la organización."})
    try:
        organizacion = Organizacion.objects.get(slug=slug)
    except Organizacion.DoesNotExist as exc:
        raise NotFound("La organización no existe.") from exc

    membresia = (
        Membresia.objects.select_related("rol", "organizacion")
        .filter(usuario=request.user, organizacion=organizacion)
        .first()
    )
    if membresia is None:
        raise PermissionDenied("No perteneces a esta organización.")

    request._membresia = membresia
    return membresia


class EsMiembro(permissions.BasePermission):
    message = "No perteneces a esta organización."

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and membresia_de(request))


class OrgPKField(serializers.PrimaryKeyRelatedField):
    """Relación por ID limitada a los registros de la organización actual."""

    def get_queryset(self):
        organizacion = self.context["organizacion"]
        return super().get_queryset().filter(organizacion=organizacion)


def es_admin(request) -> bool:
    return membresia_de(request).rol.es_administrador


def colaborador_actual(request) -> Colaborador | None:
    """Persona del directorio que corresponde a la cuenta (mismo correo)."""
    if not hasattr(request, "_colaborador"):
        organizacion = membresia_de(request).organizacion
        request._colaborador = (
            Colaborador.objects.filter(organizacion=organizacion, correo__iexact=request.user.email).first()
        )
    return request._colaborador


def es_yo(request, colaborador) -> bool:
    yo = colaborador_actual(request)
    return bool(yo and colaborador and colaborador.pk == yo.pk)


def es_lider_de(request, colaborador) -> bool:
    """La cuenta es líder directo de esa persona."""
    yo = colaborador_actual(request)
    return bool(yo and colaborador and colaborador.lider_id == yo.pk)


def es_lider(request) -> bool:
    """Tiene personas a cargo (el rol Líder es automático)."""
    yo = colaborador_actual(request)
    return bool(yo and yo.equipo.exists())


class OrganizacionViewSet(viewsets.ModelViewSet):
    """
    ViewSet base: filtra por organización y la asigna al crear.

    Permisos: todos los miembros leen; el administrador puede todo. Cada
    recurso abre lo que corresponde al resto con `puede_crear`,
    `puede_editar` y `puede_borrar` (los datos llegan con los nombres de
    campo del modelo).
    """

    permission_classes = [permissions.IsAuthenticated, EsMiembro]
    mensaje_denegado = "Tu rol no permite hacer este cambio."

    @cached_property
    def organizacion(self) -> Organizacion:
        return membresia_de(self.request).organizacion

    @cached_property
    def admin(self) -> bool:
        return es_admin(self.request)

    def get_queryset(self):
        return super().get_queryset().filter(organizacion=self.organizacion)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.request and self.request.user.is_authenticated:
            context["organizacion"] = self.organizacion
        return context

    def puede_crear(self, datos: dict) -> bool:
        return False

    def puede_editar(self, obj, datos: dict) -> bool:
        return False

    def puede_borrar(self, obj) -> bool:
        return False

    def perform_create(self, serializer):
        if not (self.admin or self.puede_crear(serializer.validated_data)):
            raise PermissionDenied(self.mensaje_denegado)
        serializer.save(organizacion=self.organizacion)

    def perform_update(self, serializer):
        if not (self.admin or self.puede_editar(serializer.instance, serializer.validated_data)):
            raise PermissionDenied(self.mensaje_denegado)
        serializer.save()

    def perform_destroy(self, instance):
        if not (self.admin or self.puede_borrar(instance)):
            raise PermissionDenied(self.mensaje_denegado)
        instance.delete()


def solo_campos(datos: dict, permitidos: set[str]) -> bool:
    """Los datos enviados solo tocan los campos permitidos."""
    return set(datos) <= permitidos
