from django.contrib import admin

from .models import Colaborador, Membresia, Organizacion, Rol


@admin.register(Organizacion)
class OrganizacionAdmin(admin.ModelAdmin):
    list_display = ("nombre", "slug", "sector", "tamano", "creado")
    search_fields = ("nombre", "slug")
    prepopulated_fields = {"slug": ("nombre",)}


@admin.register(Rol)
class RolAdmin(admin.ModelAdmin):
    list_display = ("nombre", "organizacion", "es_administrador")
    list_filter = ("organizacion", "es_administrador")


@admin.register(Membresia)
class MembresiaAdmin(admin.ModelAdmin):
    list_display = ("usuario", "organizacion", "rol", "creado")
    list_filter = ("organizacion",)


@admin.register(Colaborador)
class ColaboradorAdmin(admin.ModelAdmin):
    list_display = ("__str__", "cargo", "area", "estado", "organizacion")
    list_filter = ("organizacion", "estado", "area")
    search_fields = ("nombre", "primer_apellido", "segundo_apellido", "correo", "cargo")
