const test = require('node:test');
const assert = require('node:assert/strict');
const { appState } = require('../js/app.js');
const html = require('node:fs').readFileSync('index.html', 'utf8');
globalThis.formattaMese ||= require('../js/validators.js').formattaMese;

const riga = (id, da, a, importo, extra = {}, cliente = 'Bar', statoVendita = 'attiva') => ({
  id, profilo_id: a, quota_effettiva: importo, ...extra,
  pagamenti: { incassato_da: da, data_pagamento: '2026-12-01', vendite: { cliente_id: cliente, stato: statoVendita, servizio: 'Start annuale', clienti: { nome: cliente } } }
});
const ok = giorno => ({ ricevuta_il: giorno + 'T10:00:00Z' });

function stato(io = 'tom') {
  const s = appState();
  s.sessione = { user: { id: io } };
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
  ]).filter(m => m.aId === io || m.daId === io);
  return s;
}

test('registro: ignora la propria quota e quelle aperte di vendite annullate', () => {
  assert.deepEqual(stato().registroMovimenti.map(m => m.id).sort(), ['quota-1', 'quota-2', 'quota-3', 'quota-5']);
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
  const s = stato('ale');
  assert.deepEqual(s.registroRiquadri().map(r => [r.nome, r.totale]), [['Ricevute', 135], ['Da ricevere', 0], ['Date da te', 150], ['Da dare', 40.1]]);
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
  assert.deepEqual(trova('caffe'), ['quota-2']);
  assert.deepEqual(trova('nessuno'), []);
  assert.deepEqual(trova('nicola bar'), ['quota-5']);
});

test('registro: anche chi ha accesso globale carica solo le proprie quote', async () => {
  const s = stato();
  s.profilo = { ruolo: 'developer', ruolo_economico: 'produzione' };
  const chiamate = [];
  const query = () => {
    const filtri = [];
    chiamate.push(filtri);
    const q = { then: ok => ok({ data: [riga('9', 'ale', 'nic', 70), riga('8', 'ale', 'tom', 5)], error: null }) };
    ['select', 'gt', 'order', 'limit', 'neq'].forEach(m => { q[m] = () => q; });
    q.eq = (campo, valore) => { filtri.push([campo, valore]); return q; };
    return q;
  };
  globalThis.window = { supabaseClient: { from: query } };
  await s.caricaRegistroQuote();
  delete globalThis.window;
  assert.equal(s.registroErrore, '');
  assert.equal(chiamate.length, 4);
  assert.ok(chiamate.every(filtri => filtri.some(([, valore]) => valore === 'tom')));
  assert.ok(s.registroMovimenti.every(m => m.aId === 'tom' || m.daId === 'tom'));
  assert.ok(!html.includes('Tutto il team</button>'));
});

test('sul lime il testo e nero anche nel tema scuro', () => {
  const css = require('node:fs').readFileSync('css/style.css', 'utf8');
  assert.match(css, /html\[data-theme="dark"\] \.cons-seg button\.on\{background:var\(--lime\);color:#111/);
});

test('registro: ogni quota dice se e fatturato, cash o mista, e l\'ignoto resta senza etichetta', () => {
  const s = stato();
  const colore = percentualeFatturata => s.registroColore({ percentualeFatturata })?.testo ?? null;
  assert.equal(colore(100), 'FATTURATO');
  assert.equal(colore(0), 'CASH');
  assert.equal(colore(36), '36% fatturato · 64% cash');
  assert.equal(colore(null), null);
});

test('registro: i riquadri dividono il totale in fatturato, cash e non indicato', () => {
  const s = stato();
  s.registroMovimenti = s._registroPuri.componiMovimenti([
    riga('1', 'ale', 'tom', 100, { ...ok('2026-12-02'), percentualeFatturata: 100 }),
    riga('2', 'ale', 'tom', 30, { ...ok('2026-12-03'), percentualeFatturata: 36 }),
    riga('3', 'ale', 'tom', 7, ok('2026-12-04'))
  ]);
  const ricevute = s.registroRiquadri()[0];
  assert.equal(ricevute.totale, 137);
  assert.deepEqual(ricevute.colori.map(c => [c.testo, c.importo]), [['FATTURATO', 110.8], ['CASH', 19.2], ['NON INDICATO', 7]]);
  assert.deepEqual(s.registroRiquadri()[3].colori, []);
});

test('registro: carica le percentuali anche per le quote di rete', async () => {
  const s = stato();
  let chiesti;
  const query = tabella => {
    const data = tabella === 'pagamento_quote_rete'
      ? [{ id: 'r', pagamento_id: 'p2', a_profilo_id: 'tom', importo: 4, pagamenti: riga('x', 'ale', 'tom', 1).pagamenti }]
      : [{ ...riga('q', 'ale', 'tom', 5), pagamento_id: 'p1' }];
    const q = { then: fatto => fatto({ data, error: null }) };
    ['select', 'gt', 'order', 'limit', 'neq', 'eq'].forEach(m => { q[m] = () => q; });
    return q;
  };
  s.caricaPercentualiFatturate = async ids => { chiesti = ids; return { p1: 0, p2: 100 }; };
  globalThis.window = { supabaseClient: { from: query } };
  await s.caricaRegistroQuote();
  delete globalThis.window;
  assert.ok(chiesti.includes('p1') && chiesti.includes('p2'));
  assert.deepEqual(
    Object.fromEntries(s.registroMovimenti.map(m => [m.rete, m.percentualeFatturata])),
    { true: 100, false: 0 }
  );
});

test('registro: il tocco apre e chiude il dettaglio, il filtro lo richiude', () => {
  const s = stato();
  const q = s.registroMovimenti[0];
  s.registroTocca(q);
  assert.equal(s.registroAperta, q.id);
  s.registroTocca(q);
  assert.equal(s.registroAperta, null);
  s.registroTocca(q);
  s.registroScegli('ricevute');
  assert.equal(s.registroAperta, null);
});

test('registro: la riga di stato unisce data e fatturato o cash', () => {
  const s = stato();
  const q = s.registroMovimenti.find(m => m.id === 'quota-1');
  assert.equal(s.registroNota(q), 'Ricevuta il 2 dicembre 2026');
  assert.equal(s.registroNota({ ...q, percentualeFatturata: 0 }), 'Ricevuta il 2 dicembre 2026\u00a0· Cash');
});

test('registro: la barra di avanzamento del contratto ha il suo stile', () => {
  const css = require('node:fs').readFileSync('css/style.css', 'utf8');
  assert.match(css, /^\.ct i\{display:block;height:8px/m);
  assert.match(css, /^\.ct s\{display:block/m);
});
