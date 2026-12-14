"""
Recursos de talento con sus permisos por rol.

Todos los miembros leen (salvo candidatos) y el administrador puede todo.
Lo que se abre a líderes y colaboradores está en cada `puede_*`.
"""

from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from Inicio.tenancy import OrganizacionViewSet, colaborador_actual, es_lider, es_lider_de, es_yo, solo_campos

from . import serializers
from .models import (
    Candidato,
    Comunicado,
    Curso,
    Documento,
    Inscripcion,
    Objetivo,
    Reconocimiento,
    SolicitudAusencia,
    Vacante,
)


class ReclutamientoMixin:
    """Reclutamiento: lo gestionan administradores y líderes (quienes contratan para su equipo)."""

    mensaje_denegado = "Reclutamiento lo gestionan administradores y líderes."

    def gestiona(self) -> bool:
        return self.admin or es_lider(self.request)

    def puede_crear(self, datos) -> bool:
        return self.gestiona()

    def puede_editar(self, obj, datos) -> bool:
        return self.gestiona()

    def puede_borrar(self, obj) -> bool:
        return self.gestiona()


class VacantesViewSet(ReclutamientoMixin, OrganizacionViewSet):
    queryset = Vacante.objects.all()
    serializer_class = serializers.VacanteSerializer


class CandidatosViewSet(ReclutamientoMixin, OrganizacionViewSet):
    queryset = Candidato.objects.select_related("vacante")
    serializer_class = serializers.CandidatoSerializer

    def get_queryset(self):
        # Los datos de candidatos son personales: solo los ve quien recluta.
        queryset = super().get_queryset()
        return queryset if self.gestiona() else queryset.none()


class AusenciasViewSet(OrganizacionViewSet):
    """
    Cada persona pide sus propias ausencias (quedan pendientes). Las aprueba
    o rechaza su líder directo o un administrador. Quien la pidió puede
    retirarla mientras siga pendiente.
    """

    queryset = SolicitudAusencia.objects.select_related("colaborador")
    serializer_class = serializers.SolicitudAusenciaSerializer
    mensaje_denegado = "Solo tu líder o un administrador pueden decidir esta solicitud."

    def puede_crear(self, datos) -> bool:
        return es_yo(self.request, datos.get("colaborador")) and datos.get("estado", "pending") == "pending"

    def puede_editar(self, obj, datos) -> bool:
        if es_lider_de(self.request, obj.colaborador):
            return solo_campos(datos, {"estado"})
        return False

    def puede_borrar(self, obj) -> bool:
        return es_yo(self.request, obj.colaborador) and obj.estado == "pending"

    def perform_update(self, serializer):
        # Al cambiar el estado se registra quién decidió y cuándo (y se limpia al deshacer).
        if not (self.admin or self.puede_editar(serializer.instance, serializer.validated_data)):
            raise PermissionDenied(self.mensaje_denegado)
        extra = {}
        nuevo = serializer.validated_data.get("estado")
        if nuevo and nuevo != serializer.instance.estado:
            pendiente = nuevo == SolicitudAusencia.Estado.PENDIENTE
            extra = {
                "decidido_por": None if pendiente else colaborador_actual(self.request),
                "decidido": None if pendiente else timezone.now(),
            }
        serializer.save(**extra)


class ObjetivosViewSet(OrganizacionViewSet):
    """Las metas las gestiona su responsable, su líder o un administrador."""

    queryset = Objetivo.objects.select_related("responsable")
    serializer_class = serializers.ObjetivoSerializer
    mensaje_denegado = "Solo puedes gestionar tus metas y las de tu equipo."

    def es_suya(self, responsable) -> bool:
        return es_yo(self.request, responsable) or es_lider_de(self.request, responsable)

    def puede_crear(self, datos) -> bool:
        return self.es_suya(datos.get("responsable"))

    def puede_editar(self, obj, datos) -> bool:
        return self.es_suya(obj.responsable) and self.es_suya(datos.get("responsable", obj.responsable))

    def puede_borrar(self, obj) -> bool:
        return self.es_suya(obj.responsable)


class ReconocimientosViewSet(OrganizacionViewSet):
    """Todos envían reconocimientos a su nombre y reaccionan a los de otros."""

    queryset = Reconocimiento.objects.select_related("de", "para")
    serializer_class = serializers.ReconocimientoSerializer
    mensaje_denegado = "Los reconocimientos se envían a tu nombre."

    def puede_crear(self, datos) -> bool:
        return es_yo(self.request, datos.get("de"))

    def puede_editar(self, obj, datos) -> bool:
        return solo_campos(datos, {"reacciones"})

    def puede_borrar(self, obj) -> bool:
        return es_yo(self.request, obj.de)


class ComunicadosViewSet(OrganizacionViewSet):
    """Publica un administrador; todos reaccionan."""

    queryset = Comunicado.objects.select_related("autor")
    serializer_class = serializers.ComunicadoSerializer
    mensaje_denegado = "Solo un administrador puede publicar comunicados."

    def puede_editar(self, obj, datos) -> bool:
        return solo_campos(datos, {"reacciones"})


class CursosViewSet(OrganizacionViewSet):
    queryset = Curso.objects.all()
    serializer_class = serializers.CursoSerializer


class InscripcionesViewSet(OrganizacionViewSet):
    """El administrador asigna cursos; cada persona se inscribe y registra su avance."""

    queryset = Inscripcion.objects.select_related("curso", "colaborador")
    serializer_class = serializers.InscripcionSerializer
    mensaje_denegado = "Solo puedes registrar tu propia formación."

    def puede_crear(self, datos) -> bool:
        return es_yo(self.request, datos.get("colaborador"))

    def puede_editar(self, obj, datos) -> bool:
        return es_yo(self.request, obj.colaborador) and solo_campos(datos, {"avance", "completado"})


class DocumentosViewSet(OrganizacionViewSet):
    """Publica un administrador; cada persona confirma que leyó (solo a su nombre)."""

    queryset = Documento.objects.prefetch_related("leido_por")
    serializer_class = serializers.DocumentoSerializer
    mensaje_denegado = "Solo puedes confirmar la lectura a tu nombre."

    def puede_editar(self, obj, datos) -> bool:
        if not solo_campos(datos, {"leido_por"}):
            return False
        yo = colaborador_actual(self.request)
        antes = {c.pk for c in obj.leido_por.all()}
        despues = {c.pk for c in datos["leido_por"]}
        return bool(yo) and despues - antes <= {yo.pk} and antes <= despues
