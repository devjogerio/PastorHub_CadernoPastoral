import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const cssPath = fileURLToPath(new URL('../../../pastorhub-static/css/site.css', import.meta.url));
const iconsPath = fileURLToPath(
  new URL('../../../pastorhub-static/js/site-icons.js', import.meta.url),
);
const css = readFileSync(cssPath, 'utf8');
const icons = readFileSync(iconsPath, 'utf8');

describe('sistema de icones do site institucional', () => {
  it('usa tokens de tamanho canonicos no CSS do site', () => {
    expect(css).toMatch(/\.site-ico\s*\{[^}]*width:\s*1em/);
    expect(css).toContain('.site-ico.icon-sm');
    expect(css).toContain('.site-ico.icon-lg');
  });

  it('derivar tamanho do SiteIcons a partir da classe', () => {
    expect(icons).toContain('const SIZES = {');
    expect(icons).toContain("sm: '16'");
    expect(icons).toContain("lg: '32'");
  });
});
