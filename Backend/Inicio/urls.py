from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter(trailing_slash=True)
router.register("organizations", views.OrganizacionesViewSet, basename="organizacion")
router.register("employees", views.ColaboradoresViewSet, basename="colaborador")

urlpatterns = [
    path("health/", views.salud, name="salud"),
    path("auth/register/", views.registro, name="registro"),
    path("auth/login/", views.login, name="login"),
    *router.urls,
]
