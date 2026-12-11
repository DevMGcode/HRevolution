from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from Inicio.models import Colaborador, Membresia, Organizacion, Rol

from .models import Candidato

User = get_user_model()


class TalentoTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("admin@acme.co", "admin@acme.co", "clave-segura-123")
        self.org = Organizacion.objects.create(nombre="Acme", slug="acme")
        rol = Rol.objects.create(organizacion=self.org, nombre="Administrador", es_administrador=True)
        Membresia.objects.create(usuario=self.user, organizacion=self.org, rol=rol)
        self.client.force_authenticate(self.user)
        self.h = {"HTTP_X_ORGANIZATION": "acme"}
        self.ana = Colaborador.objects.create(
            organizacion=self.org, nombre="Ana", primer_apellido="Ruiz", correo="ana@acme.co", cargo="Analista"
        )
        self.luis = Colaborador.objects.create(
            organizacion=self.org, nombre="Luis", primer_apellido="Mejía", correo="luis@acme.co", cargo="Líder"
        )

    def test_pipeline_de_reclutamiento(self):
        job = self.client.post(
            "/api/jobs/", {"title": "Analista de datos", "mode": "Remoto", "openedAt": "2026-12-01"}, format="json", **self.h
        )
        self.assertEqual(job.status_code, 201, job.data)
        cand = self.client.post(
            "/api/candidates/",
            {"jobId": job.data["id"], "name": "Paula Zapata", "appliedAt": "2026-12-02"},
            format="json",
            **self.h,
        )
        self.assertEqual(cand.status_code, 201, cand.data)
        res = self.client.patch(f"/api/candidates/{cand.data['id']}/", {"stage": "hired"}, format="json", **self.h)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Candidato.objects.get().etapa, "hired")

    def test_solicitud_de_ausencia_valida_fechas(self):
        base = {
            "employeeId": str(self.ana.pk),
            "policyId": "vacation",
            "days": 3,
            "createdAt": "2026-12-01T10:00:00Z",
        }
        ok = self.client.post("/api/leave-requests/", {**base, "from": "2026-12-14", "to": "2026-12-16"}, format="json", **self.h)
        self.assertEqual(ok.status_code, 201, ok.data)
        self.assertEqual(ok.data["from"], "2026-12-14")
        self.assertEqual(ok.data["status"], "pending")

        bad = self.client.post("/api/leave-requests/", {**base, "from": "2026-12-16", "to": "2026-12-14"}, format="json", **self.h)
        self.assertEqual(bad.status_code, 400)

    def test_no_permite_autoreconocimiento(self):
        data = {"fromId": str(self.ana.pk), "toId": str(self.ana.pk), "value": "Ownership", "message": "¡Bien!", "createdAt": "2026-12-01T10:00:00Z"}
        self.assertEqual(self.client.post("/api/kudos/", data, format="json", **self.h).status_code, 400)
        data["toId"] = str(self.luis.pk)
        self.assertEqual(self.client.post("/api/kudos/", data, format="json", **self.h).status_code, 201)

    def test_objetivo_valida_avance(self):
        data = {
            "title": "Mejor lugar para trabajar",
            "ownerId": str(self.luis.pk),
            "scope": "company",
            "quarter": "T4 2026",
            "keyResults": [{"id": "kr1", "title": "eNPS +40", "progress": 140}],
        }
        self.assertEqual(self.client.post("/api/objectives/", data, format="json", **self.h).status_code, 400)
        data["keyResults"][0]["progress"] = 40
        self.assertEqual(self.client.post("/api/objectives/", data, format="json", **self.h).status_code, 201)

    def test_comunicados_fijados_primero(self):
        for i, fijado in enumerate([False, True]):
            self.client.post(
                "/api/announcements/",
                {"title": f"C{i}", "body": "Hola", "authorId": str(self.ana.pk), "pinned": fijado, "createdAt": f"2026-12-0{i + 1}T10:00:00Z"},
                format="json",
                **self.h,
            )
        res = self.client.get("/api/announcements/", **self.h)
        self.assertEqual([a["title"] for a in res.data], ["C1", "C0"])


class FormacionYDocumentosTests(APITestCase):
    setUp = TalentoTests.setUp

    def test_inscripcion_unica_y_avance_valido(self):
        curso = self.client.post(
            "/api/courses/",
            {"title": "Inducción", "hours": 4, "mandatory": True, "createdAt": "2026-12-01T10:00:00Z"},
            format="json",
            **self.h,
        )
        self.assertEqual(curso.status_code, 201, curso.data)
        data = {"courseId": curso.data["id"], "employeeId": str(self.ana.pk), "progress": 0, "dueDate": "2027-01-10"}
        primera = self.client.post("/api/enrollments/", data, format="json", **self.h)
        self.assertEqual(primera.status_code, 201, primera.data)
        self.assertEqual(self.client.post("/api/enrollments/", data, format="json", **self.h).status_code, 400)
        mal = self.client.patch(f"/api/enrollments/{primera.data['id']}/", {"progress": 120}, format="json", **self.h)
        self.assertEqual(mal.status_code, 400)
        ok = self.client.patch(f"/api/enrollments/{primera.data['id']}/", {"progress": 100}, format="json", **self.h)
        self.assertEqual(ok.status_code, 200)

    def test_confirmacion_de_lectura(self):
        doc = self.client.post(
            "/api/documents/",
            {"title": "Reglamento interno", "category": "Políticas", "createdAt": "2026-12-01T10:00:00Z"},
            format="json",
            **self.h,
        )
        self.assertEqual(doc.status_code, 201, doc.data)
        self.assertEqual(doc.data["acknowledgedBy"], [])
        res = self.client.patch(
            f"/api/documents/{doc.data['id']}/", {"acknowledgedBy": [str(self.ana.pk)]}, format="json", **self.h
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual([str(x) for x in res.data["acknowledgedBy"]], [str(self.ana.pk)])

    def test_no_acepta_colaboradores_de_otra_empresa(self):
        otra = Organizacion.objects.create(nombre="Otra", slug="otra")
        ajeno = Colaborador.objects.create(organizacion=otra, nombre="Eva", primer_apellido="Paz", correo="eva@otra.co", cargo="X")
        doc = self.client.post(
            "/api/documents/",
            {"title": "Política", "createdAt": "2026-12-01T10:00:00Z", "acknowledgedBy": [str(ajeno.pk)]},
            format="json",
            **self.h,
        )
        self.assertEqual(doc.status_code, 400)

    def test_id_repetido_responde_400(self):
        data = {"id": "6f1c2b9e-1111-4c1d-9a5e-000000000001", "title": "Curso", "hours": 2, "createdAt": "2026-12-01T10:00:00Z"}
        self.assertEqual(self.client.post("/api/courses/", data, format="json", **self.h).status_code, 201)
        self.assertEqual(self.client.post("/api/courses/", data, format="json", **self.h).status_code, 400)
