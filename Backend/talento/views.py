from Inicio.tenancy import OrganizacionViewSet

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


class VacantesViewSet(OrganizacionViewSet):
    queryset = Vacante.objects.all()
    serializer_class = serializers.VacanteSerializer


class CandidatosViewSet(OrganizacionViewSet):
    queryset = Candidato.objects.select_related("vacante")
    serializer_class = serializers.CandidatoSerializer


class AusenciasViewSet(OrganizacionViewSet):
    queryset = SolicitudAusencia.objects.select_related("colaborador")
    serializer_class = serializers.SolicitudAusenciaSerializer


class ObjetivosViewSet(OrganizacionViewSet):
    queryset = Objetivo.objects.select_related("responsable")
    serializer_class = serializers.ObjetivoSerializer


class ReconocimientosViewSet(OrganizacionViewSet):
    queryset = Reconocimiento.objects.select_related("de", "para")
    serializer_class = serializers.ReconocimientoSerializer


class ComunicadosViewSet(OrganizacionViewSet):
    queryset = Comunicado.objects.select_related("autor")
    serializer_class = serializers.ComunicadoSerializer


class CursosViewSet(OrganizacionViewSet):
    queryset = Curso.objects.all()
    serializer_class = serializers.CursoSerializer


class InscripcionesViewSet(OrganizacionViewSet):
    queryset = Inscripcion.objects.select_related("curso", "colaborador")
    serializer_class = serializers.InscripcionSerializer


class DocumentosViewSet(OrganizacionViewSet):
    queryset = Documento.objects.prefetch_related("leido_por")
    serializer_class = serializers.DocumentoSerializer
