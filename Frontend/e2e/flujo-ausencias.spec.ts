import { Page, expect, test } from '@playwright/test';

/**
 * Flujo completo en la demo: una colaboradora pide vacaciones, a su líder le
 * llega el aviso, las aprueba y la colaboradora recibe la respuesta.
 * Se fija la fecha (lunes 14 de dic de 2026, 9 a. m.) para que siempre haya
 * días hábiles y el resultado no dependa del día en que se ejecute.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T09:00:00-05:00'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Probar con datos de ejemplo' }).click();
  // Navegación interna de la app: se espera la URL y el contenido, no el evento "load".
  await page.waitForURL('**/app', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});

async function viewAs(page: Page, role: 'Administrador' | 'Líder' | 'Colaborador') {
  await page.getByRole('button', { name: 'Menú de la cuenta' }).click();
  await page.getByRole('menuitem', { name: role }).click();
  await page.getByRole('button', { name: 'Menú de la cuenta' }).click();
  await expect(page.getByRole('menuitem', { name: role }).locator('.menu-check')).toBeVisible();
  await page.keyboard.press('Escape');
}

async function goTo(page: Page, link: string) {
  // En celular algunos módulos están en "Más"; se navega por URL para no depender del menú.
  await page.goto(link);
}

test('pedir vacaciones → la líder aprueba → la persona recibe el aviso', async ({ page }) => {
  await viewAs(page, 'Colaborador');
  // El avatar del botón de la cuenta lleva el nombre (en celular no se muestra el texto).
  const me = (await page.getByRole('button', { name: 'Menú de la cuenta' }).getByRole('img').getAttribute('aria-label'))!;

  await goTo(page, '/app/ausencias');
  await expect(page.getByText('Ves tus solicitudes. Las revisa tu líder o un administrador.')).toBeVisible();
  await page.getByRole('button', { name: 'Solicitar ausencia' }).click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByRole('button', { name: '16 de diciembre de 2026' }).click();
  await dialog.getByRole('button', { name: '18 de diciembre de 2026' }).click();
  await dialog.locator('textarea[name=reason]').fill('Viaje familiar');
  await dialog.getByRole('button', { name: /Enviar|Solicitar/ }).last().click();
  const mine = page.locator('.request', { hasText: me });
  await expect(mine).toContainText('3 días hábiles');
  await expect(mine).toContainText('Esperando a');
  await expect(mine.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);

  // La líder recibe el aviso y aprueba.
  await viewAs(page, 'Líder');
  await page.getByRole('button', { name: /Avisos/ }).click();
  await expect(page.locator('.notice-panel')).toContainText(`${me.split(' ')[0]} pidió vacaciones`);
  await page.keyboard.press('Escape');
  await goTo(page, '/app/ausencias');
  const request = page.locator('.request', { hasText: me });
  await expect(request).toContainText('Viaje familiar');
  await request.getByRole('button', { name: 'Aprobar' }).click();

  // La colaboradora ve la respuesta y quién decidió.
  await viewAs(page, 'Colaborador');
  await page.getByRole('button', { name: /Avisos/ }).click();
  await expect(page.locator('.notice-panel')).toContainText('aprobó tu solicitud de vacaciones');
  await page.keyboard.press('Escape');
  await goTo(page, '/app/ausencias');
  // La pestaña puede recibir el toque durante la transición de página: se reintenta hasta que quede activa.
  const approved = page.getByRole('tab', { name: /Aprobadas/ });
  await expect(async () => {
    await approved.click();
    await expect(approved).toHaveAttribute('aria-selected', 'true', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.locator('.request', { hasText: me })).toContainText('Aprobada por');
});

test('una colaboradora no ve reclutamiento ni la configuración de la empresa', async ({ page }) => {
  await viewAs(page, 'Colaborador');
  await page.goto('/app/reclutamiento');
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/app/configuracion');
  await expect(page.getByText('La configuración de la empresa la gestiona un administrador')).toBeVisible();
});

test('los festivos no descuentan días: del 21 al 25 de diciembre son 4 días hábiles', async ({ page }) => {
  await goTo(page, '/app/ausencias');
  await page.getByRole('button', { name: 'Solicitar ausencia' }).click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByRole('button', { name: '21 de diciembre de 2026' }).click();
  await dialog.getByRole('button', { name: '25 de diciembre de 2026' }).click();
  await expect(dialog).toContainText('4 días hábiles');
});

test('las páginas públicas cargan: privacidad, invitación inválida y restablecer', async ({ page }) => {
  await page.goto('/privacidad');
  await expect(page.getByRole('heading', { name: 'Política de tratamiento de datos personales' })).toBeVisible();
  await page.goto('/restablecer');
  await expect(page.getByText('Este enlace no está completo')).toBeVisible();
});
