const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const nav = html.slice(html.indexOf('class="mobile-tabbar crm-tabbar"'), html.indexOf('<!-- CESTINO -->'));

test('la barra admin ha Home, Clienti, Rete, Agenda, Profilo in questo ordine', () => {
  const voci = [...nav.matchAll(/<span>(Home|Clienti|Rete|Agenda|Nuovo|Profilo)<\/span>/g)].map(m => m[1]);
  assert.deepEqual(voci, ['Home', 'Clienti', 'Rete', 'Agenda', 'Nuovo', 'Clienti', 'Profilo']);
  assert.match(nav, /x-show="isAdmin" type="button" :class="\{ on: view === 'clienti' \}" @click="apriClienti\(\)"/);
  assert.match(nav, /x-show="isAdmin" type="button" :class="\{ on: view === 'rete' \}" @click="apriRete\(\)"/);
  assert.match(nav, /x-show="!isAdmin" type="button" :class="\{ on: view === 'clienti' \}"/);
});

test('la pagina Clienti nuova vale anche per l\'admin e la vecchia lista non la copre', () => {
  assert.ok(html.includes(`<div x-show="view === 'clienti'" x-cloak`));
  assert.ok(html.includes(`<div x-show="view === 'lista'" x-transition`));
  assert.ok(!html.includes(`isAdmin && view === 'clienti')" x-transition`));
});

test('Quote e Fatturato sono tasti della Home admin, non del Profilo', () => {
  const home = html.slice(html.indexOf('<!-- DASHBOARD ADMIN -->'), html.indexOf('<!-- URGENZE SQUADRA -->'));
  assert.match(home, /@click="apriQuote\(\)"/);
  assert.match(home, /@click="apriFatturato\(\)"/);
  const profilo = html.slice(html.indexOf('<!-- MENU ADMIN -->'), html.indexOf('<!-- APP ADMIN -->'));
  assert.ok(!profilo.includes('apriQuote()'));
  assert.ok(!profilo.includes('apriFatturato()'));
  assert.ok(!profilo.includes("view = 'admin'"));
  assert.match(profilo, /apriCestino\(\)/);
});

test('apriClienti ricarica tutti i clienti se l\'admin arriva da un venditore filtrato', () => {
  const app = fs.readFileSync('js/app.js', 'utf8');
  const corpo = app.slice(app.indexOf('apriClienti() {'), app.indexOf('apriRicerca() {'));
  assert.match(corpo, /this\.caricaAlberoClienti\(\);/);
  assert.match(corpo, /if \(this\.isAdmin && this\.filtroVenditoreId\)/);
});
