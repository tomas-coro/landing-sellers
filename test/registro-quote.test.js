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

test('registro: chi non deve niente vede "Da dare" a zero, e le quote altrui non sono sue', () => {
  const s = stato();
  assert.deepEqual(s.registroRiquadri().map(r => [r.nome, r.totale]), [['Ricevute', 130], ['Da ricevere', 40.1], ['Date da te', 135], ['Da dare', 0]]);
  s.registroScegli('daDare');
  assert.equal(s.registroElenco().length, 0);
  assert.equal(s.registroTestoVuoto(), 'Non devi dare niente a nessuno.');
  s.registroScegli('daDare');
  assert.ok(!s.registroElenco().some(m => m.id === 'quota-4'));
  s.registroScegli('daRicevere');
  assert.deepEqual(s.registroElenco().map(m => m.id), ['quota-2']);
  assert.equal(s.registroTitoloElenco(), 'Da ricevere · 1 quota');
  s.registroScegli('daRicevere');
  assert.equal(s.registroFiltro, 'tutte');
});

test('registro: chi deve pagare vede le sue "Da dare"', () => {
  const s = stato();
  s.sessione = { user: { id: 'ale' } };
  assert.deepEqual(s.registroRiquadri().map(r => [r.nome, r.totale]), [['Ricevute', 135], ['Da ricevere', 0], ['Date da te', 150], ['Da dare', 40.1]]);
});

test('registro: tutto il team mostra chi paga chi', () => {
  const s = stato();
  s.registroCambiaAmbito('team');
  assert.deepEqual(s.registroRiquadri().map(r => [r.nome, r.totale]), [['Già date', 315], ['Ancora da dare', 40.1]]);
  const q = s.registroMovimenti.find(m => m.id === 'quota-4');
  assert.equal(s.registroDirezione(q), 'Alessandro → Nicola');
  assert.equal(s.registroAvviso(q), 'Da confermare');
});

test('registro: ogni quota dice da chi, quando, per quale vendita e quanto', () => {
  const s = stato();
  const q = id => s.registroMovimenti.find(m => m.id === id);
  assert.equal(s.registroDirezione(q('quota-1')), 'Da Alessandro');
  assert.equal(s.registroQuando(q('quota-1')), 'Ricevuta il 2 dicembre 2026');
  assert.equal(s.registroAvviso(q('quota-1')), '');
  assert.equal(s.registroQuando(q('quota-2')), 'Il cliente ha pagato il 1 dicembre 2026');
  assert.equal(s.registroAvviso(q('quota-2')), 'Da ricevere');
  assert.equal(s.registroDirezione(q('quota-3')), 'A Alessandro');
  assert.equal(q('quota-1').servizio, 'Start annuale');
  assert.deepEqual(s.registroGruppi().map(g => [g.nome, g.righe.length]), [['Dicembre 2026', 4]]);
});

test('registro: la ricerca trova persone e clienti, anche insieme, senza accenti e maiuscole', () => {
  const s = stato();
  const trova = testo => { s.registroTesto = testo; return s.registroElenco().map(m => m.id).sort(); };
  assert.deepEqual(trova('NICOLA'), ['quota-5']);
  assert.equal(s.registroAltreNelTeam(), 1);
  assert.deepEqual(trova('caffe'), ['quota-2']);
  assert.deepEqual(trova('nessuno'), []);
  s.registroCambiaAmbito('team');
  assert.deepEqual(trova('nicola'), ['quota-4', 'quota-5']);
  assert.deepEqual(trova('nicola tomas'), ['quota-5']);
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
