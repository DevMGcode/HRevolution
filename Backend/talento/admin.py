from django.contrib import admin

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


@admin.register(Vacante)
class VacanteAdmin(admin.ModelAdmin):
    list_display = ("titulo", "area", "modalidad", "estado", "organizacion")
    list_filter = ("organizacion", "estado")


@admin.register(Candidato)
class CandidatoAdmin(admin.ModelAdmin):
    list_display = ("nombre", "vacante", "etapa", "calificacion", "organizacion")
    list_filter = ("organizacion", "etapa")


@admin.register(SolicitudAusencia)
class SolicitudAusenciaAdmin(admin.ModelAdmin):
    list_display = ("colaborador", "politica", "desde", "hasta", "dias", "estado")
    list_filter = ("organizacion", "estado")


admin.site.register(Objetivo)
admin.site.register(Reconocimiento)
admin.site.register(Comunicado)


@admin.register(Curso)
class CursoAdmin(admin.ModelAdmin):
    list_display = ("titulo", "categoria", "horas", "obligatorio", "organizacion")
    list_filter = ("organizacion", "obligatorio")


@admin.register(Inscripcion)
class InscripcionAdmin(admin.ModelAdmin):
    list_display = ("colaborador", "curso", "avance", "fecha_limite")
    list_filter = ("organizacion",)


@admin.register(Documento)
class DocumentoAdmin(admin.ModelAdmin):
    list_display = ("titulo", "categoria", "requiere_confirmacion", "organizacion")
    list_filter = ("organizacion", "categoria")
    filter_horizontal = ("leido_por",)
