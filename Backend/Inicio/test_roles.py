"""Permisos por rol e invitaciones: el flujo completo con cuentas reales."""

from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework.test import APIClient, APITestCase

from .models import Colaborador, Invitacion, Membresia
from .tests import ORG, persona

H = {"HTTP_X_ORGANIZATION": "acme"}
CLAVE = "una-clave-segura-123"


class RolesTests(APITestCase):
    def setUp(self):
        cache.clear()  # cada prueba crea varias cuentas: el límite de intentos no aplica aquí
        self.admin = User.objects.create_user("admin@acme.co", "admin@acme.co", CLAVE)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post("/api/organizations/", ORG, format="json").status_code, 201)
        self.yo_admin = self.alta(firstName="Ana", email="admin@acme.co", role="Gerente")
        self.laura = self.alta(firstName="Laura", email="laura@acme.co", role="Líder de diseño")
        self.pedro = self.alta(firstName="Pedro", email="pedro@acme.co", role="Diseñador", managerId=self.laura)
        self.sofia = self.alta(firstName="Sofía", email="sofia@acme.co", role="Analista")

    def tearDown(self):
        cache.clear()

    # ------------------------------------------------------------ utilidades
    def alta(self, **datos) -> str:
        res = self.client.post("/api/employees/", persona(**datos), format="json", **H)
        self.assertEqual(res.status_code, 201, res.data)
        return res.data["id"]

    def cuenta(self, colaborador_id: str) -> APIClient:
        """Invita a la persona, crea su cuenta con su correo y acepta la invitación."""
        token = self.client.post(f"/api/employees/{colaborador_id}/invite/", **H).data["token"]
        correo = Colaborador.objects.get(pk=colaborador_id).correo
        cliente = APIClient()
        res = cliente.post(
            "/api/auth/register/", {"name": correo.split("@")[0], "email": correo, "password": CLAVE, "acceptPrivacy": True}, format="json"
        )
        self.assertEqual(res.status_code, 201, res.data)
        cliente.credentials(HTTP_AUTHORIZATION=f"Token {res.data['token']}")
        res = cliente.post(f"/api/invitations/{token}/accept/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual([o["slug"] for o in res.data["organizations"]], ["acme"])
        return cliente

    def ausencia(self, cliente, colaborador_id, **extra):
        datos = {
            "employeeId": colaborador_id, "policyId": "vacation", "from": "2027-01-10", "to": "2027-01-12",
            "days": 3, "reason": "Viaje familiar", "status": "pending", "createdAt": "2026-12-01T10:00:00Z",
        }
        datos.update(extra)
        return cliente.post("/api/leave-requests/", datos, format="json", **H)

    # ------------------------------------------------------------ invitaciones
    def test_invitacion_muestra_datos_y_exige_el_mismo_correo(self):
        token = self.client.post(f"/api/employees/{self.pedro}/invite/", **H).data["token"]
        info = APIClient().get(f"/api/invitations/{token}/").data
        self.assertEqual(info["organization"], "Acme S.A.S.")
        self.assertEqual(info["email"], "pedro@acme.co")

        intruso = User.objects.create_user("otro@x.co", "otro@x.co", CLAVE)
        cliente = APIClient()
        cliente.force_authenticate(intruso)
        res = cliente.post(f"/api/invitations/{token}/accept/")
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Membresia.objects.filter(usuario=intruso).exists())

    def test_solo_un_administrador_invita(self):
        pedro = self.cuenta(self.pedro)
        self.assertEqual(pedro.post(f"/api/employees/{self.sofia}/invite/", **H).status_code, 403)

    def test_la_cuenta_entra_con_el_rol_que_tiene_en_el_directorio(self):
        self.cuenta(self.laura)
        self.cuenta(self.pedro)
        self.assertEqual(Membresia.objects.get(usuario__email="laura@acme.co").rol.nombre, "Líder")
        self.assertEqual(Membresia.objects.get(usuario__email="pedro@acme.co").rol.nombre, "Colaborador")
        self.assertTrue(Invitacion.objects.filter(colaborador_id=self.pedro, aceptada__isnull=False).exists())

    # ------------------------------------------------------------ perfiles
    def test_colaborador_edita_solo_sus_datos_personales(self):
        pedro = self.cuenta(self.pedro)
        ok = pedro.patch(f"/api/employees/{self.pedro}/", {"bio": "Hola", "look": {"face": "guino"}}, format="json", **H)
        self.assertEqual(ok.status_code, 200, ok.data)
        self.assertEqual(pedro.patch(f"/api/employees/{self.pedro}/", {"role": "CEO"}, format="json", **H).status_code, 403)
        self.assertEqual(pedro.patch(f"/api/employees/{self.sofia}/", {"bio": "x"}, format="json", **H).status_code, 403)
        self.assertEqual(pedro.delete(f"/api/employees/{self.sofia}/", **H).status_code, 403)
        self.assertEqual(pedro.post("/api/employees/", persona(email="nuevo@acme.co"), format="json", **H).status_code, 403)
        self.assertEqual(pedro.patch(f"/api/employees/{self.pedro}/", {"admin": True}, format="json", **H).status_code, 403)

    def test_administrador_asigna_acceso_y_siempre_queda_uno(self):
        laura = self.cuenta(self.laura)
        res = self.client.patch(f"/api/employees/{self.laura}/", {"admin": True}, format="json", **H)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data["admin"])
        self.assertTrue(Membresia.objects.get(usuario__email="laura@acme.co").rol.es_administrador)
        # Ahora Laura puede editar a otros.
        self.assertEqual(laura.patch(f"/api/employees/{self.sofia}/", {"role": "Analista sr."}, format="json", **H).status_code, 200)
        # Laura se quita el acceso a la cuenta original; el último administrador no se puede quitar.
        self.assertEqual(laura.patch(f"/api/employees/{self.yo_admin}/", {"admin": False}, format="json", **H).status_code, 200)
        res = laura.patch(f"/api/employees/{self.laura}/", {"admin": False}, format="json", **H)
        self.assertEqual(res.status_code, 400)

    def test_nadie_borra_su_propio_perfil(self):
        self.assertEqual(self.client.delete(f"/api/employees/{self.yo_admin}/", **H).status_code, 403)

    # ------------------------------------------------------------ ausencias
    def test_flujo_de_ausencia_colaborador_pide_y_su_lider_decide(self):
        laura, pedro, sofia = self.cuenta(self.laura), self.cuenta(self.pedro), self.cuenta(self.sofia)

        self.assertEqual(self.ausencia(pedro, self.sofia).status_code, 403)  # no pide por otros
        self.assertEqual(self.ausencia(pedro, self.pedro, status="approved").status_code, 403)  # no se autoaprueba
        res = self.ausencia(pedro, self.pedro)
        self.assertEqual(res.status_code, 201, res.data)
        sid = res.data["id"]

        # El motivo es privado: Sofía ve las fechas pero no el motivo.
        vista = {s["id"]: s for s in sofia.get("/api/leave-requests/", **H).data}
        self.assertEqual(vista[sid]["reason"], "")
        self.assertEqual({s["id"]: s for s in laura.get("/api/leave-requests/", **H).data}[sid]["reason"], "Viaje familiar")

        self.assertEqual(sofia.patch(f"/api/leave-requests/{sid}/", {"status": "approved"}, format="json", **H).status_code, 403)
        self.assertEqual(pedro.patch(f"/api/leave-requests/{sid}/", {"status": "approved"}, format="json", **H).status_code, 403)
        self.assertEqual(laura.patch(f"/api/leave-requests/{sid}/", {"days": 9}, format="json", **H).status_code, 403)
        res = laura.patch(f"/api/leave-requests/{sid}/", {"status": "approved"}, format="json", **H)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(str(res.data["decidedBy"]), self.laura)  # queda registrado quién decidió
        self.assertIsNotNone(res.data["decidedAt"])
        mia = {s["id"]: s for s in pedro.get("/api/leave-requests/", **H).data}[sid]
        self.assertEqual((mia["status"], str(mia["decidedBy"])), ("approved", self.laura))

        # Una vez decidida ya no se puede retirar; una pendiente sí.
        self.assertEqual(pedro.delete(f"/api/leave-requests/{sid}/", **H).status_code, 403)
        otra = self.ausencia(pedro, self.pedro).data["id"]
        self.assertEqual(pedro.delete(f"/api/leave-requests/{otra}/", **H).status_code, 204)

    def test_lider_no_decide_fuera_de_su_equipo(self):
        laura, sofia = self.cuenta(self.laura), self.cuenta(self.sofia)
        sid = self.ausencia(sofia, self.sofia).data["id"]
        self.assertEqual(laura.patch(f"/api/leave-requests/{sid}/", {"status": "approved"}, format="json", **H).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/leave-requests/{sid}/", {"status": "approved"}, format="json", **H).status_code, 200)

    # ------------------------------------------------------------ otros módulos
    def test_metas_propias_y_del_equipo(self):
        laura, pedro = self.cuenta(self.laura), self.cuenta(self.pedro)
        meta = {"title": "Lanzar portafolio", "quarter": "T1 2027", "keyResults": [{"id": "k", "title": "x", "progress": 0}]}
        self.assertEqual(pedro.post("/api/objectives/", {**meta, "ownerId": self.pedro}, format="json", **H).status_code, 201)
        self.assertEqual(pedro.post("/api/objectives/", {**meta, "ownerId": self.sofia}, format="json", **H).status_code, 403)
        self.assertEqual(laura.post("/api/objectives/", {**meta, "ownerId": self.pedro}, format="json", **H).status_code, 201)

    def test_kudos_a_nombre_propio_y_comunicados_solo_admin(self):
        pedro = self.cuenta(self.pedro)
        kudo = {"value": "Equipo", "message": "¡Gracias!", "createdAt": "2026-12-01T10:00:00Z"}
        self.assertEqual(pedro.post("/api/kudos/", {**kudo, "fromId": self.sofia, "toId": self.laura}, format="json", **H).status_code, 403)
        self.assertEqual(pedro.post("/api/kudos/", {**kudo, "fromId": self.pedro, "toId": self.laura}, format="json", **H).status_code, 201)
        aviso = {"title": "Hola", "body": "Texto", "authorId": self.pedro, "createdAt": "2026-12-01T10:00:00Z"}
        self.assertEqual(pedro.post("/api/announcements/", aviso, format="json", **H).status_code, 403)

    def test_documentos_se_confirman_solo_a_nombre_propio(self):
        pedro = self.cuenta(self.pedro)
        doc = self.client.post(
            "/api/documents/", {"title": "Reglamento", "requiresAck": True, "createdAt": "2026-12-01T10:00:00Z"},
            format="json", **H,
        )
        self.assertEqual(doc.status_code, 201, doc.data)
        url = f"/api/documents/{doc.data['id']}/"
        self.assertEqual(pedro.patch(url, {"acknowledgedBy": [self.sofia]}, format="json", **H).status_code, 403)
        self.assertEqual(pedro.patch(url, {"acknowledgedBy": [self.pedro]}, format="json", **H).status_code, 200)
        self.assertEqual(pedro.patch(url, {"title": "Otro"}, format="json", **H).status_code, 403)

    def test_candidatos_solo_para_quien_recluta(self):
        laura, pedro = self.cuenta(self.laura), self.cuenta(self.pedro)
        vacante = {"title": "Diseñador UX", "openedAt": "2026-12-01"}
        self.assertEqual(pedro.post("/api/jobs/", vacante, format="json", **H).status_code, 403)
        job = laura.post("/api/jobs/", vacante, format="json", **H)
        self.assertEqual(job.status_code, 201, job.data)
        cand = {"jobId": job.data["id"], "name": "Marta", "appliedAt": "2026-12-02"}
        self.assertEqual(laura.post("/api/candidates/", cand, format="json", **H).status_code, 201)
        self.assertEqual(pedro.get("/api/candidates/", **H).data, [])
