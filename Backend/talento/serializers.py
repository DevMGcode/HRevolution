from rest_framework import serializers

from Inicio.models import Colaborador
from Inicio.tenancy import OrgPKField, es_admin, es_lider_de, es_yo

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


class BaseSerializer(serializers.ModelSerializer):
    """El cliente puede proponer el UUID (UI optimista); no se cambia al editar."""

    id = serializers.UUIDField(required=False)

    def validate_id(self, value):
        # Un reintento del cliente con un ID ya usado debe ser un 400, no un error de base de datos.
        if self.instance is None and self.Meta.model.objects.filter(pk=value).exists():
            raise serializers.ValidationError("Ya existe un registro con este ID.")
        return value

    def update(self, instance, validated_data):
        validated_data.pop("id", None)
        return super().update(instance, validated_data)


def colaborador_field(source: str, **kwargs) -> OrgPKField:
    return OrgPKField(source=source, queryset=Colaborador.objects.all(), **kwargs)


class VacanteSerializer(BaseSerializer):
    title = serializers.CharField(source="titulo")
    department = serializers.CharField(source="area", required=False, allow_blank=True)
    location = serializers.CharField(source="ubicacion", required=False, allow_blank=True)
    mode = serializers.ChoiceField(source="modalidad", choices=Vacante.Modalidad.choices, required=False)
    status = serializers.ChoiceField(source="estado", choices=Vacante.Estado.choices, required=False)
    openedAt = serializers.DateField(source="fecha_apertura")

    class Meta:
        model = Vacante
        fields = ["id", "title", "department", "location", "mode", "status", "openedAt"]


class CandidatoSerializer(BaseSerializer):
    jobId = OrgPKField(source="vacante", queryset=Vacante.objects.all())
    name = serializers.CharField(source="nombre")
    email = serializers.EmailField(source="correo", required=False, allow_blank=True)
    stage = serializers.ChoiceField(source="etapa", choices=Candidato.Etapa.choices, required=False)
    rating = serializers.IntegerField(source="calificacion", min_value=1, max_value=5, required=False)
    source = serializers.CharField(source="fuente", required=False, allow_blank=True)
    appliedAt = serializers.DateField(source="fecha_postulacion")

    class Meta:
        model = Candidato
        fields = ["id", "jobId", "name", "email", "stage", "rating", "source", "appliedAt"]


class SolicitudAusenciaSerializer(BaseSerializer):
    employeeId = colaborador_field("colaborador")
    policyId = serializers.CharField(source="politica")
    # "from" es palabra reservada en Python: se declara a través de locals().
    locals()["from"] = serializers.DateField(source="desde")
    to = serializers.DateField(source="hasta")
    days = serializers.IntegerField(source="dias", min_value=0)
    reason = serializers.CharField(source="motivo", required=False, allow_blank=True)
    status = serializers.ChoiceField(source="estado", choices=SolicitudAusencia.Estado.choices, required=False)
    createdAt = serializers.DateTimeField(source="creado")
    decidedBy = serializers.PrimaryKeyRelatedField(source="decidido_por", read_only=True)
    decidedAt = serializers.DateTimeField(source="decidido", read_only=True)

    class Meta:
        model = SolicitudAusencia
        fields = ["id", "employeeId", "policyId", "from", "to", "days", "reason", "status", "createdAt", "decidedBy", "decidedAt"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Las fechas se ven en el calendario del equipo; el motivo es privado:
        # solo lo ven la persona, su líder y los administradores.
        request = self.context.get("request")
        if request and not (
            es_admin(request) or es_yo(request, instance.colaborador) or es_lider_de(request, instance.colaborador)
        ):
            data["reason"] = ""
        return data

    def validate(self, attrs):
        desde = attrs.get("desde", getattr(self.instance, "desde", None))
        hasta = attrs.get("hasta", getattr(self.instance, "hasta", None))
        if desde and hasta and hasta < desde:
            raise serializers.ValidationError({"to": "La fecha final no puede ser anterior a la inicial."})
        return attrs


class ObjetivoSerializer(BaseSerializer):
    title = serializers.CharField(source="titulo")
    ownerId = colaborador_field("responsable")
    scope = serializers.ChoiceField(source="alcance", choices=Objetivo.Alcance.choices, required=False)
    quarter = serializers.CharField(source="trimestre")
    keyResults = serializers.JSONField(source="resultados_clave")

    class Meta:
        model = Objetivo
        fields = ["id", "title", "ownerId", "scope", "quarter", "keyResults"]

    def validate_keyResults(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Debe ser una lista de resultados clave.")
        for kr in value:
            progress = kr.get("progress") if isinstance(kr, dict) else None
            if not isinstance(progress, (int, float)) or not 0 <= progress <= 100:
                raise serializers.ValidationError("Cada resultado clave necesita un avance entre 0 y 100.")
        return value


class ReconocimientoSerializer(BaseSerializer):
    fromId = colaborador_field("de")
    toId = colaborador_field("para")
    value = serializers.CharField(source="valor")
    message = serializers.CharField(source="mensaje", max_length=280)
    createdAt = serializers.DateTimeField(source="creado")
    reactions = serializers.JSONField(source="reacciones", required=False)

    class Meta:
        model = Reconocimiento
        fields = ["id", "fromId", "toId", "value", "message", "createdAt", "reactions"]

    def validate(self, attrs):
        de = attrs.get("de", getattr(self.instance, "de", None))
        para = attrs.get("para", getattr(self.instance, "para", None))
        if de and para and de == para:
            raise serializers.ValidationError({"toId": "No puedes reconocerte a ti mismo."})
        return attrs


class ComunicadoSerializer(BaseSerializer):
    title = serializers.CharField(source="titulo", max_length=120)
    body = serializers.CharField(source="cuerpo")
    authorId = colaborador_field("autor")
    pinned = serializers.BooleanField(source="fijado", required=False)
    createdAt = serializers.DateTimeField(source="creado")
    reactions = serializers.JSONField(source="reacciones", required=False)

    class Meta:
        model = Comunicado
        fields = ["id", "title", "body", "authorId", "pinned", "createdAt", "reactions"]


class CursoSerializer(BaseSerializer):
    title = serializers.CharField(source="titulo", max_length=160)
    category = serializers.CharField(source="categoria", required=False, allow_blank=True)
    hours = serializers.IntegerField(source="horas", min_value=1, max_value=1000)
    description = serializers.CharField(source="descripcion", required=False, allow_blank=True)
    mandatory = serializers.BooleanField(source="obligatorio", required=False)
    createdAt = serializers.DateTimeField(source="creado")

    class Meta:
        model = Curso
        fields = ["id", "title", "category", "hours", "description", "mandatory", "createdAt"]


class InscripcionSerializer(BaseSerializer):
    courseId = OrgPKField(source="curso", queryset=Curso.objects.all())
    employeeId = colaborador_field("colaborador")
    progress = serializers.IntegerField(source="avance", min_value=0, max_value=100, required=False)
    dueDate = serializers.DateField(source="fecha_limite", required=False, allow_null=True)
    completedAt = serializers.DateTimeField(source="completado", required=False, allow_null=True)

    class Meta:
        model = Inscripcion
        fields = ["id", "courseId", "employeeId", "progress", "dueDate", "completedAt"]
        # La unicidad curso+colaborador se valida en validate() para dar un mensaje claro.
        validators = []

    def validate(self, attrs):
        curso = attrs.get("curso", getattr(self.instance, "curso", None))
        colaborador = attrs.get("colaborador", getattr(self.instance, "colaborador", None))
        repetida = Inscripcion.objects.filter(curso=curso, colaborador=colaborador)
        if self.instance is not None:
            repetida = repetida.exclude(pk=self.instance.pk)
        if curso and colaborador and repetida.exists():
            raise serializers.ValidationError({"courseId": "La persona ya está inscrita en este curso."})
        return attrs


class DocumentoSerializer(BaseSerializer):
    title = serializers.CharField(source="titulo", max_length=160)
    category = serializers.CharField(source="categoria", required=False, allow_blank=True)
    description = serializers.CharField(source="descripcion", required=False, allow_blank=True)
    url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    requiresAck = serializers.BooleanField(source="requiere_confirmacion", required=False)
    createdAt = serializers.DateTimeField(source="creado")
    acknowledgedBy = OrgPKField(source="leido_por", queryset=Colaborador.objects.all(), many=True, required=False)

    class Meta:
        model = Documento
        fields = ["id", "title", "category", "description", "url", "requiresAck", "createdAt", "acknowledgedBy"]

    def validate_url(self, value):
        return value or ""
