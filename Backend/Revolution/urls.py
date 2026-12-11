"""Rutas principales del proyecto HRevolution."""

from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("Inicio.urls")),
    path("api/", include("talento.urls")),
]
