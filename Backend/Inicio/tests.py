import uuid

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Colaborador, Membresia, Organizacion, Rol

User = get_user_model()

ORG = {
    "id": "org_acme",
    "name": "Acme S.A.S.",
    "slug": "acme",
    "industry": "tech",
    "branding": {"primary": "#772bfc", "accent": "#454bff", "radius": 16},
    "modules": ["people", "timeoff"],
    "terminology": {"employees": "Talento"},
    "departments": ["Ingeniería"],
    "values": ["Ownership"],
    "leavePolicies": [{"id": "vacation", "name": "Vacaciones", "daysPerYear": 15, "color": "#772bfc"}],
}


def persona(**extra):
    data = {
        "firstName": "Valentina",
        "lastName": "Gómez",
        "secondLastName": "Herrera",
        "email": "valentina@acme.co",
        "role": "Desarrolladora",
        "department": "Ingeniería",
        "skills": ["Angular", "Django"],
        "social": {"instagram": "https://instagram.com/vale"},
        "group": "Grupo 1",
    }
    data.update(extra)
    return data


class AutenticacionTests(APITestCase):
    def test_registro_y_login_devuelven_token(self):
        res = self.client.post(
            "/api/auth/register/",
            {"name": "Meli", "email": "Meli@Ejemplo.co", "password": "una-clave-segura-123", "acceptPrivacy": True},
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data["token"])
        self.assertEqual(res.data["user"]["email"], "meli@ejemplo.co")

        res = self.client.post(
            "/api/auth/login/", {"email": "meli@ejemplo.co", "password": "una-clave-segura-123"}, format="json"
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["organizations"], [])

    def test_login_con_clave_incorrecta(self):
        User.objects.create_user("ana@ejemplo.co", "ana@ejemplo.co", "una-clave-segura-123")
        res = self.client.post("/api/auth/login/", {"email": "ana@ejemplo.co", "password": "otra"}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_registro_rechaza_clave_debil(self):
        res = self.client.post(
            "/api/auth/register/", {"name": "X", "email": "x@ejemplo.co", "password": "12345678", "acceptPrivacy": True}, format="json"
        )
        self.assertEqual(res.status_code, 400)


class MultiempresaTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user("admin@acme.co", "admin@acme.co", "clave-segura-123")
        self.client.force_authenticate(self.admin)
        res = self.client.post("/api/organizations/", ORG, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.headers = {"HTTP_X_ORGANIZATION": "acme"}

    def test_crear_organizacion_asigna_administrador_y_roles(self):
        org = Organizacion.objects.get(slug="acme")
        self.assertEqual(org.marca["primary"], "#772bfc")
        self.assertEqual(set(org.roles.values_list("nombre", flat=True)), {"Administrador", "Líder", "Colaborador"})
        self.assertTrue(Membresia.objects.get(usuario=self.admin, organizacion=org).rol.es_administrador)

    def test_ficha_de_la_oficina_se_guarda_y_valida(self):
        res = self.client.post("/api/employees/", persona(), format="json", **self.headers)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["look"], {})
        pk = res.data["id"]

        look = {"face": "guino", "glasses": "redondas", "hat": "lana", "hatColor": "#f59e0b"}
        res = self.client.patch(f"/api/employees/{pk}/", {"look": look}, format="json", **self.headers)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(Colaborador.objects.get(pk=pk).ficha, look)

        res = self.client.patch(f"/api/employees/{pk}/", {"look": {"face": "x" * 40}}, format="json", **self.headers)
        self.assertEqual(res.status_code, 400)

    def test_crud_de_colaborador_con_campos_en_camel_case(self):
        res = self.client.post("/api/employees/", persona(), format="json", **self.headers)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["secondLastName"], "Herrera")
        self.assertEqual(res.data["skills"], ["Angular", "Django"])

        colaborador = Colaborador.objects.get()
        self.assertEqual(colaborador.primer_apellido, "Gómez")
        self.assertEqual(colaborador.fase, "Grupo 1")

        res = self.client.patch(
            f"/api/employees/{colaborador.pk}/", {"status": "leave"}, format="json", **self.headers
        )
        self.assertEqual(res.status_code, 200)
        colaborador.refresh_from_db()
        self.assertEqual(colaborador.estado, "leave")

    def test_acepta_id_generado_por_el_cliente(self):
        client_id = str(uuid.uuid4())
        res = self.client.post("/api/employees/", persona(id=client_id), format="json", **self.headers)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["id"], client_id)

    def test_requiere_encabezado_de_organizacion(self):
        res = self.client.get("/api/employees/")
        self.assertEqual(res.status_code, 400)

    def test_otra_empresa_no_ve_ni_modifica_los_datos(self):
        self.client.post("/api/employees/", persona(), format="json", **self.headers)
        colaborador = Colaborador.objects.get()

        intruso = User.objects.create_user("otro@beta.co", "otro@beta.co", "clave-segura-123")
        self.client.force_authenticate(intruso)
        self.client.post("/api/organizations/", {**ORG, "id": "org_beta", "slug": "beta", "name": "Beta"}, format="json")

        self.assertEqual(self.client.get("/api/employees/", **self.headers).status_code, 403)
        res = self.client.get("/api/employees/", HTTP_X_ORGANIZATION="beta")
        self.assertEqual(res.data, [])
        res = self.client.patch(
            f"/api/employees/{colaborador.pk}/", {"role": "Hackeado"}, format="json", HTTP_X_ORGANIZATION="beta"
        )
        self.assertEqual(res.status_code, 404)

    def test_no_permite_lider_de_otra_organizacion(self):
        otra = Organizacion.objects.create(nombre="Beta", slug="beta")
        ajeno = Colaborador.objects.create(
            organizacion=otra, nombre="Ana", primer_apellido="Ruiz", correo="ana@beta.co", cargo="Líder"
        )
        res = self.client.post("/api/employees/", persona(managerId=str(ajeno.pk)), format="json", **self.headers)
        self.assertEqual(res.status_code, 400)
        self.assertIn("managerId", res.data)

    def test_solo_el_administrador_cambia_la_configuracion(self):
        org = Organizacion.objects.get(slug="acme")
        miembro = User.objects.create_user("m@acme.co", "m@acme.co", "clave-segura-123")
        Membresia.objects.create(usuario=miembro, organizacion=org, rol=Rol.objects.get(organizacion=org, nombre="Colaborador"))

        self.client.force_authenticate(miembro)
        res = self.client.patch(f"/api/organizations/{org.pk}/", {"name": "Otra"}, format="json")
        self.assertEqual(res.status_code, 403)

        self.client.force_authenticate(self.admin)
        res = self.client.patch(
            f"/api/organizations/{org.pk}/", {"branding": {"primary": "#0ea5a4", "accent": "#3b82f6"}}, format="json"
        )
        self.assertEqual(res.status_code, 200)
        org.refresh_from_db()
        self.assertEqual(org.marca["primary"], "#0ea5a4")
