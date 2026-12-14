"""Cuenta: aceptación de datos, restablecer contraseña, mis datos, historial e invitación por correo."""

import re

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from .models import Cambio, Consentimiento
from .tests import ORG, persona

H = {"HTTP_X_ORGANIZATION": "acme"}
CLAVE = "una-clave-segura-123"
CORREO_SMTP = {"EMAIL_HOST": "smtp.prueba", "BREVO_API_KEY": "", "FRONTEND_URL": "https://app.prueba"}


class CuentaTests(APITestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def registrar(self, email="meli@ejemplo.co", **extra):
        datos = {"name": "Meli", "email": email, "password": CLAVE, "acceptPrivacy": True, **extra}
        return self.client.post("/api/auth/register/", datos, format="json")

    # ------------------------------------------------------------ Ley 1581
    def test_registro_exige_y_guarda_la_autorizacion_de_datos(self):
        self.assertEqual(self.registrar(acceptPrivacy=False).status_code, 400)
        res = self.client.post(
            "/api/auth/register/", {"name": "Meli", "email": "meli@ejemplo.co", "password": CLAVE}, format="json"
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.registrar().status_code, 201)
        self.assertEqual(Consentimiento.objects.get(usuario__email="meli@ejemplo.co").version, "2026-12")

    def test_descargar_mis_datos_y_borrar_la_cuenta(self):
        token = self.registrar().data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        datos = self.client.get("/api/auth/account/").data
        self.assertEqual(datos["account"]["email"], "meli@ejemplo.co")
        self.assertEqual(len(datos["privacyConsents"]), 1)

        self.assertEqual(self.client.delete("/api/auth/account/", {"password": "otra"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete("/api/auth/account/", {"password": CLAVE}, format="json").status_code, 204)
        self.assertFalse(User.objects.filter(email="meli@ejemplo.co").exists())

    def test_el_unico_administrador_no_puede_borrar_su_cuenta(self):
        token = self.registrar().data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.client.post("/api/organizations/", ORG, format="json")
        res = self.client.delete("/api/auth/account/", {"password": CLAVE}, format="json")
        self.assertEqual(res.status_code, 409)
        self.assertIn("único administrador", res.data["detail"])

    # ------------------------------------------------------------ contraseña
    @override_settings(EMAIL_HOST="", BREVO_API_KEY="")
    def test_sin_correo_configurado_no_se_ofrece_recuperar_contrasena(self):
        self.assertFalse(self.client.get("/api/health/").data["email"])
        res = self.client.post("/api/auth/password-reset/", {"email": "meli@ejemplo.co"}, format="json")
        self.assertEqual(res.status_code, 503)

    @override_settings(**CORREO_SMTP)
    def test_con_correo_configurado_la_salud_lo_avisa(self):
        self.assertTrue(self.client.get("/api/health/").data["email"])

    @override_settings(**CORREO_SMTP)
    def test_restablecer_contrasena_con_el_enlace_del_correo(self):
        self.registrar()
        res = self.client.post("/api/auth/password-reset/", {"email": "MELI@ejemplo.co"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        enlace = re.search(r"https://app\.prueba/restablecer\?uid=(\S+)&token=(\S+)", mail.outbox[0].body)
        uid, token = enlace.groups()

        debil = {"uid": uid, "token": token, "password": "1234"}
        self.assertEqual(self.client.post("/api/auth/password-reset/confirm/", debil, format="json").status_code, 400)
        nueva = {"uid": uid, "token": token, "password": "otra-clave-muy-segura-9"}
        res = self.client.post("/api/auth/password-reset/confirm/", nueva, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["token"])
        # El enlace solo sirve una vez y la clave vieja deja de funcionar.
        self.assertEqual(self.client.post("/api/auth/password-reset/confirm/", nueva, format="json").status_code, 400)
        login = {"email": "meli@ejemplo.co", "password": CLAVE}
        self.assertEqual(self.client.post("/api/auth/login/", login, format="json").status_code, 401)

    @override_settings(**CORREO_SMTP)
    def test_restablecer_no_revela_si_el_correo_existe(self):
        res = self.client.post("/api/auth/password-reset/", {"email": "nadie@ejemplo.co"}, format="json")
        self.assertEqual((res.status_code, res.data), (200, {"sent": True}))
        self.assertEqual(len(mail.outbox), 0)


class HistorialEInvitacionTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user("admin@acme.co", "admin@acme.co", CLAVE)
        self.client.force_authenticate(self.admin)
        self.client.post("/api/organizations/", ORG, format="json")
        self.yo = self.client.post("/api/employees/", persona(firstName="Ana", email="admin@acme.co"), format="json", **H).data["id"]
        self.lider = self.client.post("/api/employees/", persona(firstName="Laura", email="laura@acme.co"), format="json", **H).data["id"]
        self.pedro = self.client.post("/api/employees/", persona(firstName="Pedro", email="pedro@acme.co"), format="json", **H).data["id"]

    def tearDown(self):
        cache.clear()

    def test_historial_registra_quien_cambio_datos_laborales(self):
        cambio = {"role": "Diseñador sénior", "managerId": self.lider, "bio": "no se audita"}
        self.assertEqual(self.client.patch(f"/api/employees/{self.pedro}/", cambio, format="json", **H).status_code, 200)
        historial = self.client.get(f"/api/employees/{self.pedro}/history/", **H).data
        por_campo = {h["field"]: h for h in historial}
        self.assertEqual(set(por_campo), {"role", "managerId"})
        self.assertEqual(por_campo["role"]["to"], "Diseñador sénior")
        self.assertTrue(por_campo["managerId"]["to"].startswith("Laura"))
        self.assertTrue(por_campo["role"]["by"].startswith("Ana"))
        self.assertEqual(Cambio.objects.count(), 2)

    def test_el_historial_es_privado(self):
        otro = User.objects.create_user("sofia@x.co", "sofia@x.co", CLAVE)
        cliente = APIClient()
        cliente.force_authenticate(otro)
        self.assertIn(cliente.get(f"/api/employees/{self.pedro}/history/", **H).status_code, {403, 404})

    def test_invitacion_sin_correo_configurado_solo_devuelve_el_enlace(self):
        res = self.client.post(f"/api/employees/{self.pedro}/invite/", **H)
        self.assertFalse(res.data["emailed"])
        self.assertEqual(len(mail.outbox), 0)

    @override_settings(**CORREO_SMTP)
    def test_invitacion_llega_por_correo(self):
        res = self.client.post(f"/api/employees/{self.pedro}/invite/", **H)
        self.assertTrue(res.data["emailed"])
        self.assertEqual(mail.outbox[0].to, ["pedro@acme.co"])
        self.assertIn(f"https://app.prueba/invitacion/{res.data['token']}", mail.outbox[0].body)
