from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from . import correo
from .models import Cambio, Colaborador, Invitacion, Membresia, Organizacion, Rol
from .roles import correos_admin, es_admin_colaborador, rol_para
from .serializers import (
    ColaboradorSerializer,
    LoginSerializer,
    OrganizacionSerializer,
    RegistroSerializer,
)
from .tenancy import OrganizacionViewSet, colaborador_actual, es_yo, solo_campos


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
    """
    Revisión de salud para el hosting: confirma que el API y la base responden.
    También le dice a la app si puede enviar correos (para mostrar o no
    "¿Olvidaste tu contraseña?").
    """
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return Response({"status": "ok", "email": correo.configurado()})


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


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def solicitar_restablecimiento(request):
    """
    Envía un enlace para crear una contraseña nueva. Responde lo mismo exista
    o no la cuenta, para no revelar qué correos están registrados.
    """
    if not correo.configurado():
        return Response(
            {"detail": "La recuperación por correo aún no está disponible. Pídele a un administrador que te ayude."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    email = str(request.data.get("email", "")).strip().lower()
    user = User.objects.filter(username__iexact=email, is_active=True).first() if email else None
    if user:
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        url = correo.enlace(f"/restablecer?uid={uid}&token={token}")
        correo.enviar(
            user.email,
            "Crea una contraseña nueva · HRevolution",
            f"Hola, {user.first_name or user.email}:\n\n"
            f"Recibimos una solicitud para restablecer tu contraseña. Crea una nueva aquí:\n{url}\n\n"
            "El enlace vence en 2 horas y solo funciona una vez. Si no lo pediste, ignora este correo: "
            "tu contraseña sigue igual.\n\n— HRevolution",
        )
    return Response({"sent": True})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def restablecer_contrasena(request):
    """Cambia la contraseña con el enlace del correo y abre la sesión."""
    invalido = Response(
        {"detail": "El enlace venció o ya se usó. Pide uno nuevo."}, status=status.HTTP_400_BAD_REQUEST
    )
    try:
        user = User.objects.get(pk=force_str(urlsafe_base64_decode(str(request.data.get("uid", "")))), is_active=True)
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        return invalido
    if not default_token_generator.check_token(user, str(request.data.get("token", ""))):
        return invalido
    password = str(request.data.get("password", ""))
    try:
        if len(password) < 8:
            raise ValidationError("La contraseña debe tener al menos 8 caracteres.")
        validate_password(password, user)
    except ValidationError as error:
        return Response({"password": list(error.messages)}, status=status.HTTP_400_BAD_REQUEST)
    user.set_password(password)
    user.save(update_fields=["password"])
    # Se cierran las sesiones abiertas en otros dispositivos.
    Token.objects.filter(user=user).delete()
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


# Lo que cada persona puede cambiar de su propio perfil. El resto (cargo,
# área, líder, estado, acceso...) lo administra la organización.
CAMPOS_PERSONALES = {
    "celular", "foto", "redes", "habilidades", "biografia", "ficha", "cumpleanos", "historial_laboral",
}


class ColaboradoresViewSet(OrganizacionViewSet):
    queryset = Colaborador.objects.select_related("lider", "rol")
    serializer_class = ColaboradorSerializer
    mensaje_denegado = "Solo puedes editar tus datos personales. El resto lo cambia un administrador."

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.action == "list" and self.request.user.is_authenticated:
            context["correos_admin"] = correos_admin(self.organizacion)
        return context

    def puede_editar(self, obj, datos) -> bool:
        return es_yo(self.request, obj) and solo_campos(datos, CAMPOS_PERSONALES)

    def perform_update(self, serializer):
        antes = _datos_laborales(serializer.instance)
        super().perform_update(serializer)
        despues = _datos_laborales(serializer.instance)
        autor = colaborador_actual(self.request)
        Cambio.objects.bulk_create(
            Cambio(
                organizacion=self.organizacion,
                colaborador=serializer.instance,
                autor=autor,
                campo=campo,
                antes=antes[campo],
                despues=despues[campo],
            )
            for campo in CAMPOS_AUDITADOS
            if antes[campo] != despues[campo]
        )

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Historial de cambios del perfil: lo ven la persona y los administradores."""
        colaborador = self.get_object()
        if not (self.admin or es_yo(request, colaborador)):
            raise PermissionDenied("Solo la persona y los administradores ven este historial.")
        cambios = colaborador.historial.select_related("autor")[:50]
        return Response(
            [
                {
                    "id": c.pk,
                    "field": c.campo,
                    "from": c.antes,
                    "to": c.despues,
                    "by": f"{c.autor.nombre} {c.autor.primer_apellido}" if c.autor else "",
                    "at": c.fecha,
                }
                for c in cambios
            ]
        )

    def perform_destroy(self, instance):
        if es_yo(self.request, instance):
            raise PermissionDenied("No puedes eliminar tu propio perfil.")
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"])
    def invite(self, request, pk=None):
        """Genera (o reutiliza) el enlace de invitación de una persona. Solo administradores."""
        if not self.admin:
            raise PermissionDenied("Solo un administrador puede invitar personas.")
        colaborador = self.get_object()
        invitacion = (
            Invitacion.objects.filter(colaborador=colaborador, aceptada__isnull=True).order_by("-creado").first()
        )
        if invitacion is None or invitacion.vencida:
            invitacion = Invitacion.objects.create(organizacion=self.organizacion, colaborador=colaborador)
        miembro = Membresia.objects.filter(
            organizacion=self.organizacion, usuario__email__iexact=colaborador.correo
        ).exists()
        # Con correo configurado, la invitación también llega a su bandeja.
        enviado = False
        if correo.configurado() and request.data.get("send", True) is not False:
            quien = colaborador_actual(request)
            url = correo.enlace(f"/invitacion/{invitacion.token}")
            enviado = correo.enviar(
                colaborador.correo,
                f"Te invitaron a {self.organizacion.nombre} en HRevolution",
                f"Hola, {colaborador.nombre}:\n\n"
                f"{quien.nombre if quien else 'Tu equipo'} te invitó a {self.organizacion.nombre}. "
                "Con tu cuenta podrás ver y editar tus datos, pedir ausencias y participar con tu equipo.\n\n"
                f"Acepta la invitación aquí:\n{url}\n\n"
                f"Entra o crea tu cuenta con este mismo correo ({colaborador.correo}). "
                "El enlace vence en 14 días.\n\n— HRevolution",
            )
        return Response(
            {
                "token": invitacion.token,
                "email": colaborador.correo,
                "expiresAt": invitacion.creado + Invitacion.VIGENCIA,
                "alreadyMember": miembro,
                "emailed": enviado,
            }
        )


# Datos laborales que quedan en el historial (nombre del campo en el API).
CAMPOS_AUDITADOS = (
    "firstName", "lastName", "secondLastName", "email", "role", "department",
    "managerId", "status", "location", "startDate", "group", "admin",
)


def _datos_laborales(c: Colaborador) -> dict[str, str]:
    """Valores legibles de los datos auditados (el líder por nombre, el estado en español)."""
    c.refresh_from_db()
    lider = c.lider
    return {
        "firstName": c.nombre,
        "lastName": c.primer_apellido,
        "secondLastName": c.segundo_apellido,
        "email": c.correo,
        "role": c.cargo,
        "department": c.area,
        "managerId": f"{lider.nombre} {lider.primer_apellido}" if lider else "",
        "status": c.get_estado_display(),
        "location": c.ubicacion,
        "startDate": c.fecha_ingreso.isoformat() if c.fecha_ingreso else "",
        "group": c.fase or "",
        "admin": "Administrador" if es_admin_colaborador(c) else "Sin acceso de administrador",
    }


def _invitacion_vigente(token: str) -> Invitacion:
    return get_object_or_404(Invitacion.objects.select_related("organizacion", "colaborador"), pk=token)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def invitacion(request, token):
    """Datos públicos mínimos de una invitación, para mostrarla antes de entrar."""
    inv = _invitacion_vigente(token)
    return Response(
        {
            "organization": inv.organizacion.nombre,
            "person": str(inv.colaborador),
            "email": inv.colaborador.correo,
            "accepted": inv.aceptada is not None,
            "expired": inv.vencida,
        }
    )


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@throttle_classes([AuthThrottle])
def aceptar_invitacion(request, token):
    """Une la cuenta a la organización con el rol que tiene la persona en el directorio."""
    inv = _invitacion_vigente(token)
    if inv.vencida:
        return Response({"detail": "La invitación venció. Pide un enlace nuevo."}, status=status.HTTP_410_GONE)
    colaborador = inv.colaborador
    if request.user.email.lower() != colaborador.correo.lower():
        return Response(
            {"detail": f"Esta invitación es para {colaborador.correo}. Entra con ese correo."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    with transaction.atomic():
        Membresia.objects.get_or_create(
            usuario=request.user,
            organizacion=inv.organizacion,
            defaults={"rol": rol_para(colaborador, es_admin_colaborador(colaborador))},
        )
        if inv.aceptada is None:
            inv.aceptada = timezone.now()
            inv.save(update_fields=["aceptada"])
    return Response(_sesion(request.user))


@api_view(["GET", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
@throttle_classes([AuthThrottle])
def mi_cuenta(request):
    """
    Derechos del titular (Ley 1581 de 2012):
      GET: descarga de los datos personales asociados a la cuenta.
      DELETE: borra la cuenta (pide la contraseña). Los registros del
      directorio de cada organización los administra esa organización.
    """
    user = request.user
    if request.method == "GET":
        perfiles = Colaborador.objects.filter(correo__iexact=user.email).select_related("organizacion")
        return Response(
            {
                "account": {"name": user.first_name, "email": user.email, "createdAt": user.date_joined},
                "privacyConsents": [
                    {"version": c.version, "acceptedAt": c.aceptado} for c in user.consentimientos.all()
                ],
                "organizations": [
                    {"name": m.organizacion.nombre, "role": m.rol.nombre}
                    for m in user.membresias.select_related("organizacion", "rol")
                ],
                "profiles": [
                    {"organization": p.organizacion.nombre, **ColaboradorSerializer(p).data} for p in perfiles
                ],
            }
        )

    if not user.check_password(str(request.data.get("password", ""))):
        return Response({"detail": "La contraseña no es correcta."}, status=status.HTTP_400_BAD_REQUEST)
    for membresia in user.membresias.filter(rol__es_administrador=True).select_related("organizacion"):
        otros = Membresia.objects.filter(organizacion=membresia.organizacion, rol__es_administrador=True).exclude(
            usuario=user
        )
        if not otros.exists():
            return Response(
                {
                    "detail": f"Eres el único administrador de {membresia.organizacion.nombre}. "
                    "Asigna otro administrador antes de borrar tu cuenta."
                },
                status=status.HTTP_409_CONFLICT,
            )
    user.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
