from django.contrib.auth import authenticate
from django.db import transaction
from rest_framework import permissions, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .models import Colaborador, Membresia, Organizacion, Rol
from .serializers import (
    ColaboradorSerializer,
    LoginSerializer,
    OrganizacionSerializer,
    RegistroSerializer,
)
from .tenancy import OrganizacionViewSet


class AuthThrottle(AnonRateThrottle):
    rate = "20/min"


def _sesion(user) -> dict:
    token, _ = Token.objects.get_or_create(user=user)
    organizaciones = Organizacion.objects.filter(membresias__usuario=user)
    return {
        "token": token.key,
        "user": {"name": user.first_name or user.email, "email": user.email},
        "organizations": OrganizacionSerializer(organizaciones, many=True).data,
    }


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def salud(request):
    """Revisión de salud para el hosting: confirma que el API y la base responden."""
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return Response({"status": "ok"})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def registro(request):
    serializer = RegistroSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    return Response(_sesion(user), status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def login(request):
    serializer = LoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = authenticate(
        request,
        username=serializer.validated_data["email"].strip().lower(),
        password=serializer.validated_data["password"],
    )
    if user is None:
        return Response({"detail": "Correo o contraseña incorrectos."}, status=status.HTTP_401_UNAUTHORIZED)
    return Response(_sesion(user))


class EsAdministradorDeLaOrganizacion(permissions.BasePermission):
    message = "Solo un administrador puede cambiar la configuración de la organización."

    def has_object_permission(self, request, view, obj) -> bool:
        if request.method in permissions.SAFE_METHODS:
            return True
        return Membresia.objects.filter(
            usuario=request.user, organizacion=obj, rol__es_administrador=True
        ).exists()


class OrganizacionesViewSet(viewsets.ModelViewSet):
    """
    Organizaciones del usuario. Al crear una, quien la crea queda como
    administrador y se generan los roles base.
    """

    serializer_class = OrganizacionSerializer
    permission_classes = [permissions.IsAuthenticated, EsAdministradorDeLaOrganizacion]

    def get_queryset(self):
        return Organizacion.objects.filter(membresias__usuario=self.request.user).distinct()

    @transaction.atomic
    def perform_create(self, serializer):
        organizacion = serializer.save()
        admin = Rol.objects.create(organizacion=organizacion, nombre="Administrador", es_administrador=True)
        Rol.objects.create(organizacion=organizacion, nombre="Líder")
        Rol.objects.create(organizacion=organizacion, nombre="Colaborador")
        Membresia.objects.create(usuario=self.request.user, organizacion=organizacion, rol=admin)


class ColaboradoresViewSet(OrganizacionViewSet):
    queryset = Colaborador.objects.select_related("lider")
    serializer_class = ColaboradorSerializer
