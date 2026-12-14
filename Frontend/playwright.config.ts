import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de punta a punta: recorren la app real en el navegador.
 * Usan el Chrome instalado (no descargan navegadores) y levantan `ng serve`
 * si no está corriendo. Ejecutar con: npm run e2e
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // Pocas a la vez: con muchas, el servidor de desarrollo no alcanza a responder.
  workers: 2,
  retries: process.env['CI'] ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4200',
    channel: 'chrome',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'celular', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: {
    command: 'npx ng serve --port 4200',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
