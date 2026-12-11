"""Punto de entrada ASGI del proyecto HRevolution."""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Revolution.settings")

application = get_asgi_application()
