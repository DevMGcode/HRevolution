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
    path("auth/password-reset/", views.solicitar_restablecimiento, name="solicitar-restablecimiento"),
    path("auth/account/", views.mi_cuenta, name="mi-cuenta"),
    path("auth/password-reset/confirm/", views.restablecer_contrasena, name="restablecer-contrasena"),
    path("invitations/<str:token>/", views.invitacion, name="invitacion"),
    path("invitations/<str:token>/accept/", views.aceptar_invitacion, name="aceptar-invitacion"),
    *router.urls,
]
