"""
Roles dentro de una organización.

- Administrador: lo asigna otro administrador; puede todo.
- Líder: automático, es quien tiene personas a cargo en el directorio.
- Colaborador: el resto.

Una cuenta se reconoce en el directorio por su correo. El rol de la cuenta
vive en su membresía; el del directorio (`Colaborador.rol`) sirve para que
la persona entre con el rol correcto cuando acepte su invitación.
"""

from rest_framework.exceptions import ValidationError

from .models import Colaborador, Membresia, Organizacion, Rol


def rol_base(organizacion: Organizacion, nombre: str, admin: bool = False) -> Rol:
    rol, _ = Rol.objects.get_or_create(
        organizacion=organizacion, nombre=nombre, defaults={"es_administrador": admin}
    )
    return rol


def rol_para(colaborador: Colaborador, admin: bool) -> Rol:
    organizacion = colaborador.organizacion
    if admin:
        return rol_base(organizacion, "Administrador", admin=True)
    return rol_base(organizacion, "Líder" if colaborador.equipo.exists() else "Colaborador")


def correos_admin(organizacion: Organizacion) -> set[str]:
    """Correos (en minúsculas) de las cuentas administradoras."""
    return {
        correo.lower()
        for correo in Membresia.objects.filter(organizacion=organizacion, rol__es_administrador=True)
        .values_list("usuario__email", flat=True)
    }


def es_admin_colaborador(colaborador: Colaborador, correos: set[str] | None = None) -> bool:
    if colaborador.rol_id and colaborador.rol.es_administrador:
        return True
    correos = correos if correos is not None else correos_admin(colaborador.organizacion)
    return colaborador.correo.lower() in correos


def membresia_de_colaborador(colaborador: Colaborador) -> Membresia | None:
    return (
        Membresia.objects.select_related("rol")
        .filter(organizacion=colaborador.organizacion, usuario__email__iexact=colaborador.correo)
        .first()
    )


def asignar_acceso(colaborador: Colaborador, admin: bool) -> None:
    """Da o quita el rol de administrador (en el directorio y en la cuenta, si existe)."""
    membresia = membresia_de_colaborador(colaborador)
    if not admin and es_admin_colaborador(colaborador):
        otros = Membresia.objects.filter(organizacion=colaborador.organizacion, rol__es_administrador=True)
        if membresia:
            otros = otros.exclude(pk=membresia.pk)
        if not otros.exists():
            raise ValidationError({"admin": "Debe quedar al menos un administrador con cuenta."})
    rol = rol_para(colaborador, admin)
    colaborador.rol = rol
    colaborador.save(update_fields=["rol"])
    if membresia and membresia.rol_id != rol.pk:
        membresia.rol = rol
        membresia.save(update_fields=["rol"])
