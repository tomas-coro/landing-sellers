const test = require('node:test');
const assert = require('node:assert/strict');
const { appState } = require('../js/app.js');
globalThis.formattaMese ||= require('../js/validators.js').formattaMese;

const riga = (id, da, a, importo, extra = {}, cliente = 'Bar', statoVendita = 'attiva') => ({
  id, profilo_id: a, quota_effettiva: importo, ...extra,
  pagamenti: { incassato_da: da, data_pagamento: '2026-12-01', vendite: { cliente_id: cliente, stato: statoVendita, servizio: 'Start annuale', clienti: { nome: cliente } } }
});
const ok = giorno => ({ ricevuta_il: giorno + 'T10:00:00Z' });

function stato() {
  const s = appState();
  s.sessione = { user: { id: 'tom' } };
  s.profilo = { ruolo: 'developer', ruolo_economico: 'produzione' };
  s.mappaNomiVenditori = { tom: 'Tomas', ale: 'Alessandro', nic: 'Nicola' };
  s.registroMovimenti = s._registroPuri.componiMovimenti([
    riga('1', 'ale', 'tom', 100, ok('2026-12-02')),
    riga('2', 'ale', 'tom', 40.1, {}, 'Caffè Nero'),
    riga('3', 'tom', 'ale', 135, ok('2026-12-05'), 'Clamimi'),
    riga('4', 'ale', 'nic', 50, { consegnata_il: '2026-12-10T10:00:00Z' }),
    riga('5', 'nic', 'tom', 30, ok('2026-12-03')),
    riga('6', 'ale', 'ale', 500),
    riga('7', 'ale', 'tom', 999, {}, 'Annullato', 'annullata')
  ]);
  return s;
}

test('registro: ignora la propria quota e quelle aperte di vendite annullate', () => {
  assert.deepEqual(stato().registroMovimenti.map(m => m.id).sort(), ['quota-1', 'quota-2', 'quota-3', 'quota-4', 'quota-5']);
});

test('registro: ogni quota dice a chi, quando, per quale vendita e quanto', () => {
  const s = stato();
  const q = id => s.registroMovimenti.find(m => m.id === id);
  assert.equal(s.registroDirezione(q('quota-1')), 'Alessandro → Tu');
  assert.equal(s.registroQuando(q('quota-1')), 'Data il 2 dicembre 2026');
  assert.equal(s.registroQuando(q('quota-4')), 'Data il 10 dicembre 2026 · da confermare');
  assert.equal(s.registroQuando(q('quota-2')), 'Incassata dal cliente il 1 dicembre 2026');
  assert.equal(q('quota-1').servizio, 'Start annuale');
});

test('registro: la ricerca trova persone e clienti, anche insieme, senza accenti e maiuscole', () => {
  const s = stato();
  const trova = testo => { s.registroTesto = testo; return s.registroElenco().map(m => m.id).sort(); };
  assert.deepEqual(trova('NICOLA'), ['quota-4', 'quota-5']);
  assert.deepEqual(trova('caffe'), ['quota-2']);
  assert.deepEqual(trova('nicola tomas'), ['quota-5']);
  assert.deepEqual(trova('nessuno'), []);
  trova('ale');
  assert.deepEqual(s.registroTotali(), { date: 285, daDare: 40.1 });
});

test('registro: prima le quote da dare, poi quelle date per mese', () => {
  const s = stato();
  assert.deepEqual(s.registroGruppi().map(g => [g.nome, g.righe.length]), [['Ancora da dare', 1], ['Dicembre 2026', 4]]);
  s.registroFiltro = 'date';
  assert.deepEqual(s.registroElenco().map(m => m.id), ['quota-4', 'quota-3', 'quota-5', 'quota-1']);
  s.registroFiltro = 'aperte';
  assert.deepEqual(s.registroElenco().map(m => m.id), ['quota-2']);
});

test('registro: tutto il team solo ad admin, developer e referente', () => {
  const s = stato();
  assert.equal(s.registroVedeTutti(), true);
  s.profilo = { ruolo: 'venditore', ruolo_economico: 'referente' };
  assert.equal(s.registroVedeTutti(), true);
  s.profilo = { ruolo: 'venditore', ruolo_economico: null };
  assert.equal(s.registroVedeTutti(), false);
});

test('sul lime il testo e nero anche nel tema scuro', () => {
  const css = require('node:fs').readFileSync('css/style.css', 'utf8');
  assert.match(css, /html\[data-theme="dark"\] \.reg-apri :is\(strong,small,i\)[^{]*\{color:#111!important\}/);
  assert.match(css, /html\[data-theme="dark"\] \.cons-seg button\.on\{background:var\(--lime\);color:#111/);
});
