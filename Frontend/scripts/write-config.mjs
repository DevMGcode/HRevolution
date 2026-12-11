// Ajusta app-config.json del build publicado con las variables del hosting.
// En local no se ejecuta: el repositorio conserva apiUrl vacío (modo local).
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../dist/hrevolution/browser/app-config.json', import.meta.url);
const config = JSON.parse(readFileSync(file, 'utf8'));

const apiUrl = process.env.API_URL?.trim().replace(/\/+$/, '');
if (apiUrl) {
  if (!/^https:\/\//.test(apiUrl)) throw new Error('API_URL debe empezar por https://');
  config.apiUrl = apiUrl;
}
if (process.env.PLATFORM_NAME) config.platformName = process.env.PLATFORM_NAME;

writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
console.log(`app-config.json → apiUrl: ${config.apiUrl || '(modo local)'}`);
