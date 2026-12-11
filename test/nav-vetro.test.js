const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('css/style.css', 'utf8');
const app = fs.readFileSync('js/app.js', 'utf8');
const sw = fs.readFileSync('service-worker.js', 'utf8');
const nav = html.slice(html.indexOf('class="mobile-tabbar crm-tabbar"'), html.indexOf('<!-- CESTINO -->'));
const menu = html.slice(html.indexOf('<!-- AZIONI RAPIDE + -->'), html.indexOf('<!-- AZIONI RAPIDE CLIENTE -->'));
const blocco = css.slice(css.indexOf('/* ===== Nav vetro'));

test('la nav ha la capsula come primo elemento e il + senza etichetta, in mezzo alle voci', () => {
  assert.match(nav, /aria-label="Navigazione principale"[^>]*>\s*<span class="nav-cap" aria-hidden="true"><\/span>/);
  const ordine = [...nav.matchAll(/<span>(Home|Clienti|Rete|Agenda|Profilo)<\/span>|class="(mobile-tabbar-add)"/g)].map(m => m[1] || m[2]);
  assert.deepEqual(ordine, ['Home', 'Clienti', 'Rete', 'Agenda', 'mobile-tabbar-add', 'Clienti', 'Profilo']);
  assert.ok(!nav.includes('<span>Nuovo</span>'));
  assert.match(nav, /class="mobile-tabbar-add"[\s\S]*?aria-label="Nuovo"/);
});

test('le icone attive sono piene: ogni voce ha un svg.f e i tratti aperti hanno classe o', () => {
  assert.ok((nav.match(/<svg class="f"/g) || []).length >= 5);
  assert.match(blocco, /button\.on>svg\.f\{fill:currentColor\}/);
  assert.match(blocco, /svg\.f \.o\{fill:none\}/);
});

test('il menu del + ha 3 voci compatte, senza titolo, maniglia ne Annulla', () => {
  const voci = [...menu.matchAll(/<span>(Nuovo cliente|Registra vendita|Registra incasso)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(voci, ['Nuovo cliente', 'Registra vendita', 'Registra incasso']);
  assert.ok(!menu.includes('Annulla'));
  assert.ok(!menu.includes('quick-action-handle'));
  assert.ok(!menu.includes('Cosa vuoi aggiungere?</span>'));
  assert.match(menu, /vaiNuovoCliente\(\)/);
  assert.match(menu, /apriEconomia\(\)/);
  assert.match(menu, /apriIncasso\(\)/);
  assert.match(menu, /@click\.self="menuAzioneAperto = false"/);
});

test('il foglio azioni rapide del cliente non e stato toccato dal nuovo menu', () => {
  assert.match(html, /class="quick-action-overlay client-action-overlay"/);
  assert.match(css, /\.quick-action-sheet\{/);
});

test('il CSS ha vetro vero, capsula, fallback e reduced-motion', () => {
  assert.match(blocco, /backdrop-filter:blur\(30px\) saturate\(1\.7\)/);
  assert.match(blocco, /@supports not/);
  assert.match(blocco, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(blocco, /@media \(max-width:999px\)/);
  assert.match(blocco, /\.nav-cap\{display:none\}/);
});

test('lo spazio sotto i contenuti e la barra vendita seguono la nuova altezza', () => {
  assert.match(blocco, /--mobile-tabbar-h:80px/);
  assert.match(blocco, /\.vendita-bar\{[^}]*bottom:calc\(var\(--mobile-tabbar-h\) \+ env\(safe-area-inset-bottom\) \+ 6px\)/);
  assert.match(css, /\.toast-stack\.toast-sopra-barra\{bottom:calc\(var\(--mobile-tabbar-h\)/);
});

test('la capsula viene avviata in init e lo swipe-back ignora il nuovo overlay', () => {
  assert.match(app, /this\.applicaTema\(this\.temaPreferenza\);\s*this\.avviaCapsulaNav\(\);/);
  assert.match(app, /avviaCapsulaNav\(\) \{/);
  assert.match(app, /\.plus-overlay/);
  assert.match(app, /MutationObserver\(pianifica\)/);
});

test('il service worker e stato aggiornato alla versione della nav in vetro', () => {
  assert.ok(Number(sw.match(/venditori-le-shell-v(\d+)/)[1]) >= 255);
});
