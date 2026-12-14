"""
Serializadores de Inicio.

Los modelos usan nombres en español (convención del equipo) y el API expone
los nombres en camelCase que consume el frontend en Angular.
"""

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import Colaborador, Consentimiento, Organizacion
from .roles import asignar_acceso, es_admin_colaborador
from .tenancy import OrgPKField

User = get_user_model()


class OrganizacionSerializer(serializers.ModelSerializer):
    id = serializers.CharField(required=False, max_length=64)
    name = serializers.CharField(source="nombre", max_length=120)
    tagline = serializers.CharField(source="eslogan", required=False, allow_blank=True)
    industry = serializers.CharField(source="sector", required=False)
    country = serializers.CharField(source="pais", required=False)
    locale = serializers.CharField(source="idioma", required=False)
    currency = serializers.CharField(source="moneda", required=False)
    size = serializers.CharField(source="tamano", required=False, allow_blank=True)
    branding = serializers.JSONField(source="marca", required=False)
    modules = serializers.JSONField(source="modulos", required=False)
    terminology = serializers.JSONField(source="terminologia", required=False)
    departments = serializers.JSONField(source="areas", required=False)
    values = serializers.JSONField(source="valores", required=False)
    leavePolicies = serializers.JSONField(source="politicas_ausencia", required=False)
    createdAt = serializers.DateTimeField(source="creado", read_only=True)

    class Meta:
        model = Organizacion
        fields = [
            "id", "name", "slug", "tagline", "industry", "country", "locale", "currency", "size",
            "branding", "modules", "terminology", "departments", "values", "leavePolicies", "createdAt",
        ]

    def validate_id(self, value: str) -> str:
        if self.instance is None and Organizacion.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Ya existe una organización con este identificador.")
        return value

    def validate_branding(self, value):
        if not isinstance(value, dict) or "primary" not in value:
            raise serializers.ValidationError("La marca debe incluir al menos el color principal.")
        return value

    def update(self, instance, validated_data):
        validated_data.pop("id", None)
        return super().update(instance, validated_data)


class ColaboradorSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    def validate_id(self, value):
        if self.instance is None and Colaborador.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Ya existe un registro con este ID.")
        return value

    firstName = serializers.CharField(source="nombre", max_length=50)
    lastName = serializers.CharField(source="primer_apellido", max_length=50)
    secondLastName = serializers.CharField(source="segundo_apellido", required=False, allow_blank=True)
    email = serializers.EmailField(source="correo")
    phone = serializers.CharField(source="celular", required=False, allow_blank=True)
    photoUrl = serializers.CharField(source="foto", required=False, allow_blank=True, allow_null=True)
    group = serializers.CharField(source="fase", required=False, allow_blank=True, allow_null=True)
    workHistory = serializers.CharField(source="historial_laboral", required=False, allow_blank=True, allow_null=True)
    social = serializers.JSONField(source="redes", required=False)
    role = serializers.CharField(source="cargo", max_length=80)
    department = serializers.CharField(source="area", required=False, allow_blank=True)
    managerId = OrgPKField(source="lider", queryset=Colaborador.objects.all(), required=False, allow_null=True)
    location = serializers.CharField(source="ubicacion", required=False, allow_blank=True)
    startDate = serializers.DateField(source="fecha_ingreso", required=False, allow_null=True)
    birthday = serializers.CharField(source="cumpleanos", required=False, allow_blank=True, allow_null=True)
    status = serializers.ChoiceField(source="estado", choices=Colaborador.Estado.choices, required=False)
    skills = serializers.JSONField(source="habilidades", required=False)
    bio = serializers.CharField(source="biografia", required=False, allow_blank=True, allow_null=True)
    look = serializers.JSONField(source="ficha", required=False)
    # Acceso de administrador: se lee del rol y solo un administrador lo cambia.
    admin = serializers.BooleanField(required=False, write_only=True)

    class Meta:
        model = Colaborador
        fields = [
            "id", "firstName", "lastName", "secondLastName", "email", "phone", "photoUrl", "group",
            "workHistory", "social", "role", "department", "managerId", "location", "startDate",
            "birthday", "status", "skills", "bio", "look", "admin",
        ]

    def validate_look(self, value):
        if value is None:
            return {}
        if not isinstance(value, dict) or len(value) > 12:
            raise serializers.ValidationError("La ficha debe ser un objeto con las opciones elegidas.")
        if any(not isinstance(v, str) or len(v) > 20 for v in value.values()):
            raise serializers.ValidationError("Cada opción de la ficha debe ser un texto corto.")
        return value

    def validate(self, attrs):
        # Los campos opcionales pueden llegar como null desde el cliente.
        for field in ("foto", "fase", "historial_laboral", "cumpleanos", "biografia"):
            if attrs.get(field, "") is None:
                attrs[field] = ""
        lider = attrs.get("lider")
        if lider and self.instance and lider.pk == self.instance.pk:
            raise serializers.ValidationError({"managerId": "Una persona no puede ser su propio líder."})
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["admin"] = es_admin_colaborador(instance, self.context.get("correos_admin"))
        return data

    def create(self, validated_data):
        admin = validated_data.pop("admin", None)
        colaborador = super().create(validated_data)
        if admin:
            asignar_acceso(colaborador, True)
        return colaborador

    def update(self, instance, validated_data):
        validated_data.pop("id", None)
        admin = validated_data.pop("admin", None)
        colaborador = super().update(instance, validated_data)
        if admin is not None and admin != es_admin_colaborador(colaborador):
            asignar_acceso(colaborador, admin)
        return colaborador


class RegistroSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    # Ley 1581 de 2012: la cuenta solo se crea con autorización expresa.
    acceptPrivacy = serializers.BooleanField(write_only=True)

    def validate_acceptPrivacy(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("Debes aceptar la política de tratamiento de datos.")
        return value

    def validate_email(self, value: str) -> str:
        value = value.strip().lower()
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Ya existe una cuenta con este correo.")
        return value

    def validate(self, attrs):
        validate_password(attrs["password"], User(username=attrs["email"], email=attrs["email"]))
        return attrs

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["email"],
            email=validated_data["email"],
            password=validated_data["password"],
            first_name=validated_data["name"][:150],
        )
        Consentimiento.objects.create(usuario=user, version=settings.PRIVACY_POLICY_VERSION)
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
