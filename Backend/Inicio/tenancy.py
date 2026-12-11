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

from .models import Membresia, Organizacion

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


class OrganizacionViewSet(viewsets.ModelViewSet):
    """ViewSet base: filtra por organización y la asigna al crear."""

    permission_classes = [permissions.IsAuthenticated, EsMiembro]

    @cached_property
    def organizacion(self) -> Organizacion:
        return membresia_de(self.request).organizacion

    def get_queryset(self):
        return super().get_queryset().filter(organizacion=self.organizacion)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.request and self.request.user.is_authenticated:
            context["organizacion"] = self.organizacion
        return context

    def perform_create(self, serializer):
        serializer.save(organizacion=self.organizacion)
