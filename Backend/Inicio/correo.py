"""
Envío de correos transaccionales (restablecer contraseña, invitaciones).

Se elige el medio según las variables de entorno:
  1. BREVO_API_KEY: API HTTP de Brevo (gratis hasta 300 correos al día y solo
     pide verificar el correo remitente, sin dominio propio). Va por HTTPS, así
     que funciona aunque el hosting bloquee los puertos de SMTP.
  2. EMAIL_HOST (+ usuario y clave): SMTP clásico con el backend de Django.
  3. Nada configurado: el correo se escribe en el log (útil en desarrollo).
"""

import json
import logging
import urllib.error
import urllib.request

from django.conf import settings
from django.core.mail import send_mail

log = logging.getLogger(__name__)

BREVO_URL = "https://api.brevo.com/v3/smtp/email"


def configurado() -> bool:
    """Hay un medio real de envío (no solo el log)."""
    return bool(settings.BREVO_API_KEY or settings.EMAIL_HOST)


def enviar(destino: str, asunto: str, texto: str) -> bool:
    """Envía un correo de texto. Nunca lanza: devuelve si se pudo enviar."""
    try:
        if settings.BREVO_API_KEY:
            return _por_brevo(destino, asunto, texto)
        send_mail(asunto, texto, settings.DEFAULT_FROM_EMAIL, [destino])
        return True
    except Exception:  # noqa: BLE001 - un correo fallido no debe tumbar la petición
        log.exception("No se pudo enviar el correo «%s»", asunto)
        return False


def _por_brevo(destino: str, asunto: str, texto: str) -> bool:
    nombre, remitente = settings.EMAIL_SENDER_NAME, settings.DEFAULT_FROM_EMAIL
    cuerpo = {
        "sender": {"name": nombre, "email": remitente},
        "to": [{"email": destino}],
        "subject": asunto,
        "textContent": texto,
    }
    peticion = urllib.request.Request(
        BREVO_URL,
        data=json.dumps(cuerpo).encode(),
        headers={"api-key": settings.BREVO_API_KEY, "content-type": "application/json", "accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(peticion, timeout=10) as respuesta:
            return 200 <= respuesta.status < 300
    except urllib.error.HTTPError as error:
        log.error("Brevo rechazó el correo «%s»: %s %s", asunto, error.code, error.read()[:300])
        return False


def enlace(ruta: str) -> str:
    """URL absoluta del frontend para poner en un correo."""
    return f"{settings.FRONTEND_URL.rstrip('/')}/{ruta.lstrip('/')}"
