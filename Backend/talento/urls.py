from rest_framework.routers import DefaultRouter

from . import views

# Los nombres de los recursos coinciden con los que usa el frontend.
router = DefaultRouter(trailing_slash=True)
router.register("jobs", views.VacantesViewSet, basename="vacante")
router.register("candidates", views.CandidatosViewSet, basename="candidato")
router.register("leave-requests", views.AusenciasViewSet, basename="ausencia")
router.register("objectives", views.ObjetivosViewSet, basename="objetivo")
router.register("kudos", views.ReconocimientosViewSet, basename="reconocimiento")
router.register("announcements", views.ComunicadosViewSet, basename="comunicado")
router.register("courses", views.CursosViewSet, basename="curso")
router.register("enrollments", views.InscripcionesViewSet, basename="inscripcion")
router.register("documents", views.DocumentosViewSet, basename="documento")

urlpatterns = router.urls
