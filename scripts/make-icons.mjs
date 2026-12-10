/**
 * Icônes de la PWA (plan M7.5) : une petite loco rouge souriante sur sa voie en bois, sous un
 * ciel clair. Rendu du SVG en PNG par Chromium (Playwright) : 192, 512 et 512 « maskable »
 * (motif dans la zone sûre de 80 %), et 180 pour l'écran d'accueil d'iOS (addendum 0.8 D :
 * carrée et opaque, iOS arrondit lui-même et noircirait des coins transparents).
 * Usage : node scripts/make-icons.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../public/icons/', import.meta.url));

/** Le motif, dans un carré de 512 ; `scale` < 1 le resserre au centre (maskable). */
function svg(scale, rounded) {
  const t = (256 * (1 - scale)).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#BFE6FA"/><stop offset="1" stop-color="#8FD0F2"/>
    </linearGradient>
    <clipPath id="c"><rect width="512" height="512" rx="${rounded ? 112 : 0}"/></clipPath>
  </defs>
  <g clip-path="url(#c)">
    <rect width="512" height="512" fill="url(#sky)"/>
    <ellipse cx="256" cy="560" rx="420" ry="200" fill="#8FD16A"/>
    <g transform="translate(${t} ${t}) scale(${scale})">
      <!-- Fumée -->
      <circle cx="356" cy="92" r="34" fill="#fff"/><circle cx="398" cy="66" r="24" fill="#fff"/>
      <circle cx="322" cy="70" r="22" fill="#fff"/>
      <!-- Cheminée -->
      <rect x="300" y="100" width="64" height="80" rx="10" fill="#2A2733"/>
      <rect x="290" y="96" width="84" height="20" rx="8" fill="#FFC53D"/>
      <!-- Voie en bois -->
      <rect x="40" y="420" width="432" height="40" rx="14" fill="#E8C9A0"/>
      <rect x="40" y="432" width="432" height="8" fill="#C49A6C"/>
      <!-- Corps de la loco (vue de face) -->
      <rect x="112" y="170" width="288" height="240" rx="70" fill="#E5484D"/>
      <rect x="112" y="380" width="288" height="44" rx="16" fill="#9E2A33"/>
      <!-- Roues -->
      <circle cx="160" cy="420" r="34" fill="#2A2733"/><circle cx="160" cy="420" r="16" fill="#E5484D"/>
      <circle cx="352" cy="420" r="34" fill="#2A2733"/><circle cx="352" cy="420" r="16" fill="#E5484D"/>
      <!-- Visage -->
      <circle cx="256" cy="282" r="104" fill="#FFC53D"/>
      <circle cx="256" cy="282" r="90" fill="#F6EAD4"/>
      <circle cx="222" cy="262" r="15" fill="#2A2733"/><circle cx="290" cy="262" r="15" fill="#2A2733"/>
      <circle cx="227" cy="256" r="5" fill="#fff"/><circle cx="295" cy="256" r="5" fill="#fff"/>
      <path d="M210 304 Q256 346 302 304" stroke="#2A2733" stroke-width="11" fill="none" stroke-linecap="round"/>
      <circle cx="198" cy="300" r="12" fill="#F5A3A6" opacity="0.8"/>
      <circle cx="314" cy="300" r="12" fill="#F5A3A6" opacity="0.8"/>
    </g>
  </g>
</svg>`;
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, scale, rounded] of [
  ['icon-192.png', 192, 1, true],
  ['icon-512.png', 512, 1, true],
  ['icon-maskable-512.png', 512, 0.8, false],
  ['apple-touch-icon.png', 180, 1, false],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">
      <img src="data:image/svg+xml;base64,${Buffer.from(svg(scale, rounded)).toString('base64')}" width="${size}" height="${size}">
    </body></html>`,
  );
  await page.locator('img').screenshot({ path: OUT + name, omitBackground: true });
  console.log('écrit', name);
}
await browser.close();
