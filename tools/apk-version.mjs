/**
 * Gera android/version.properties com versionCode/versionName automáticos:
 *   versionCode = nº de commits do repo (ou APK_VERSION_CODE quando definido)
 *   versionName = versão do package.json + sufixo do commit atual
 *
 * O Gradle lê este arquivo; sem ele, o APK usa 1/1.0 (build local puro).
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(raiz, 'package.json'), 'utf8'));

let commits = 1;
try {
  commits = Number.parseInt(execSync('git rev-list --count HEAD', { cwd: raiz }).toString().trim(), 10) || 1;
} catch {
  // fora de um repositório git (CI checkout superficial, download zip...)
}

let sha = 'local';
if (process.env.GITHUB_SHA) {
  sha = process.env.GITHUB_SHA.slice(0, 7);
} else {
  try {
    sha = execSync('git rev-parse --short HEAD', { cwd: raiz }).toString().trim() || 'local';
  } catch {
    // segue com "local"
  }
}

const versionCode = Number(process.env.APK_VERSION_CODE) || commits;
const versionName = `${pkg.version}-${sha}`;
const conteudo = `# Gerado por tools/apk-version.mjs — não versionar ajustes manuais aqui.\nversionCode=${versionCode}\nversionName=${versionName}\n`;

writeFileSync(path.join(raiz, 'android', 'version.properties'), conteudo);
console.log(`APK: versionCode=${versionCode} versionName=${versionName}`);
