const test = require('node:test');
const assert = require('node:assert/strict');
const { appState } = require('../js/app.js');

const ALESSANDRO = 'u-alessandro';

function riga(id, pagamentoId, profiloId, quota, clienteId = 'c1', clienteNome = 'Cobiat') {
  return {
    id,
    pagamento_id: pagamentoId,
    profilo_id: profiloId,
    quota_effettiva: quota,
    ricevuta_il: null,
    consegnata_il: null,
    consegna_gruppo_id: null,
    pagamenti: {
      id: pagamentoId,
      incassato_da: ALESSANDRO,
      stato: 'incassato',
      importo: 200,
      data_pagamento: '2026-11-27',
      note: '',
      vendite: { cliente_id: clienteId, clienti: { nome: clienteNome } }
    }
  };
}

function clienteFinto(righe, profili) {
  const catena = {
    select: () => catena,
    eq: () => catena,
    neq: () => catena,
    is: () => catena,
    gt: () => catena,
    then: (ok) => ok({ data: righe, error: null })
  };
  return {
    from: () => catena,
    rpc: (nome) => {
      if (nome === 'get_partecipanti_economici') return Promise.resolve({ data: profili, error: null });
      return Promise.resolve({ data: [], error: null });
    }
  };
}

async function carica(righe, profili) {
  globalThis.window = { supabaseClient: clienteFinto(righe, profili) };
  const s = { ...appState(), sessione: { user: { id: ALESSANDRO } }, mostraToast() {} };
  await s.caricaQuoteDaTrasferire();
  return s;
}

const profili = [
  { id: 'u-nicola', nome: 'Nicola', username: 'nicola', ruolo: 'venditore', ruolo_economico: null },
  { id: 'u-tomas', nome: 'Tomas', username: 'tomas', ruolo: 'developer', ruolo_economico: 'produzione' },
  { id: 'u-sara', nome: 'Sara', username: 'sara', ruolo: 'venditore', ruolo_economico: null }
];

test('3 quote sullo stesso cliente a 3 persone diverse restano 3 righe', async () => {
  const s = await carica([
    riga('q1', 'p1', 'u-nicola', 37.33),
    riga('q2', 'p1', 'u-tomas', 37.33),
    riga('q3', 'p1', 'u-sara', 45)
  ], profili);
  assert.equal(s.quoteDaTrasferire.length, 3);
  assert.equal(s.quoteDaTrasferireRaggruppate().length, 3);
});

test('due persone con lo stesso nome visibile non si fondono in una riga sola', async () => {
  const doppioni = [
    { id: 'u-nicola', nome: 'Nicola', username: null, ruolo: 'venditore', ruolo_economico: null },
    { id: 'u-sara', nome: 'Nicola', username: null, ruolo: 'venditore', ruolo_economico: null }
  ];
  const s = await carica([
    riga('q1', 'p1', 'u-nicola', 37.33),
    riga('q2', 'p1', 'u-sara', 45)
  ], doppioni);
  assert.equal(s.quoteDaTrasferireRaggruppate().length, 2);
});

test('se i nomi non si caricano le quote di persone diverse restano separate', async () => {
  const s = await carica([
    riga('q1', 'p1', 'u-nicola', 37.33),
    riga('q2', 'p1', 'u-tomas', 37.33),
    riga('q3', 'p1', 'u-sara', 45)
  ], []);
  assert.equal(s.quoteDaTrasferireRaggruppate().length, 3);
  const totale = s.quoteDaTrasferireRaggruppate().reduce((t, q) => t + q.quota_effettiva, 0);
  assert.equal(Math.round(totale * 100) / 100, 119.66);
});

test('lo stesso destinatario su due incassi dello stesso cliente si somma in una riga', async () => {
  const s = await carica([
    riga('q1', 'p1', 'u-nicola', 30),
    riga('q2', 'p2', 'u-nicola', 30)
  ], profili);
  const gruppi = s.quoteDaTrasferireRaggruppate();
  assert.equal(gruppi.length, 1);
  assert.equal(gruppi[0].quota_effettiva, 60);
});

test('due destinatari sullo stesso incasso hanno chiavi di riga diverse (Alpine ne disegna una per chiave)', async () => {
  const s = await carica([
    riga('q1', 'p1', 'u-nicola', 37.33),
    riga('q2', 'p1', 'u-tomas', 37.33)
  ], profili);
  const gruppi = s.quoteDaTrasferireRaggruppate();
  assert.equal(gruppi.length, 2);
  assert.deepEqual(gruppi[0].pagamentoIds, gruppi[1].pagamentoIds);
  assert.equal(new Set(gruppi.map(g => g.chiave)).size, 2);
});

test('le righe della schermata Quote hanno chiavi uniche per fonte', () => {
  const html = require('node:fs').readFileSync('index.html', 'utf8');
  assert.match(html, /x-for="r in righeQuote\(\)" :key="r\.chiave"/);
  const s = appState();
  s.trasferimentiDaConfermare = [{ id: 'q1', pagamento_id: 'p1', clienteId: 'c1', clienteNome: 'Cobiat', quota_effettiva: 10, pagamenti: { incassato_da: 'a' } }];
  s.consegneInArrivo = [{ gruppoId: 'g1', totale: 20, controparteNome: 'Sara', tipo: 'CASH', righe: [{ id: 'q2', pagamento_id: 'p1', clienteNome: 'Cobiat', quota_effettiva: 20 }] }];
  s.quoteReteDaConfermare = [{ id: 'q1', pagamento_id: 'p1', importo: 5, clienteNome: 'Cobiat' }];
  s.nomeVenditorePerId = () => '';
  const righe = s.righeDaRicevere();
  assert.equal(new Set(righe.map(r => r.chiave)).size, 3);
  assert.equal(s.totaleSchedaQuote('ric'), 35);
});
