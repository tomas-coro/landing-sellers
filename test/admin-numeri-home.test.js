const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const clienti = require('../js/app-clienti.js');
const { rigaCliente, filtraRighe, pubblicatoQuestoMese } = clienti.__puri;

const ADESSO = new Date();
const questoMese = new Date(ADESSO.getFullYear(), ADESSO.getMonth(), 10, 12).toISOString();
const meseScorso = new Date(ADESSO.getFullYear(), ADESSO.getMonth() - 1, 10, 12).toISOString();

const dati = [
  { id: 'a', nome: 'A', stato: 'vinto', stato_produzione: 'in_lavorazione' },
  { id: 'b', nome: 'B', stato: 'vinto', stato_produzione: 'in_lavorazione' },
  { id: 'c', nome: 'C', stato: 'vinto', stato_produzione: 'pubblicato', pubblicato_il: questoMese },
  { id: 'd', nome: 'D', stato: 'vinto', stato_produzione: 'pubblicato', pubblicato_il: meseScorso },
  { id: 'e', nome: 'E', stato: 'vinto', stato_produzione: 'pubblicato' },
  { id: 'f', nome: 'F', stato: 'contattato', stato_produzione: 'da_iniziare' }
];
const righe = dati.map(c => rigaCliente(c, null, '2026-12-09'));

test('filtro "lavorazione": stessi clienti del numero In lavorazione della Home admin', () => {
  const attesi = dati.filter(c => c.stato_produzione === 'in_lavorazione').map(c => c.id);
  assert.deepEqual(filtraRighe(righe, 'lavorazione').map(r => r.id), attesi);
});

test('filtro "pubblicati_mese": solo pubblicati con data nel mese corrente', () => {
  assert.deepEqual(filtraRighe(righe, 'pubblicati_mese').map(r => r.id), ['c']);
  assert.equal(pubblicatoQuestoMese(''), false);
  assert.equal(pubblicatoQuestoMese('non-una-data'), false);
});

test('i filtri nuovi si combinano con la ricerca', () => {
  assert.deepEqual(filtraRighe(righe, 'lavorazione', 'b').map(r => r.id), ['b']);
});

test('i quattro numeri della Home admin aprono la sezione dedicata', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const griglia = html.slice(html.indexOf('<div class="admin-stat-grid">'), html.indexOf('<div class="admin-quick">'));
  assert.match(griglia, /<button type="button" class="admin-stat" @click="apriFatturato\(\)">/);
  assert.match(griglia, /<button type="button" class="admin-stat" @click="apriClienti\(\)">/);
  assert.match(griglia, /clientiApriFiltrati\('lavorazione'\)/);
  assert.match(griglia, /clientiApriFiltrati\('pubblicati_mese'\)/);
  assert.ok(!griglia.includes('<div class="admin-stat"'));
});
