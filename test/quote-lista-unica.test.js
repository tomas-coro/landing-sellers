const test = require('node:test');
const assert = require('node:assert/strict');
const { appState } = require('../js/app.js');
globalThis.formattaEuro ||= require('../js/validators.js').formattaEuro;

function stato(extra = {}) {
  const chiamate = [];
  const s = {
    ...appState(),
    chiediConferma: async () => true,
    confermaConsegna: async g => chiamate.push(['consegna', g.gruppoId]),
    confermaQuotaConDettaglio: async q => chiamate.push(['trasferimento', q.pagamentoIds, q.quota_effettiva]),
    confermaQuotaReteConDettaglio: async q => chiamate.push(['rete', q.id]),
    ...extra
  };
  return { s, chiamate };
}

const riga = fonte => ({ fonte, chiave: fonte, importo: 10, chi: 'Da Sara', pagamentoIds: ['p1'], origine: { gruppoId: 'g1', id: 'r1', pagamentoIds: ['p1'], quota_effettiva: 10 } });

test('ogni fonte conferma con la sua funzione', async () => {
  const { s, chiamate } = stato();
  for (const fonte of ['consegna', 'trasferimento', 'rete']) await s.eseguiQuota(riga(fonte));
  assert.deepEqual(chiamate.map(c => c[0]), ['consegna', 'trasferimento', 'rete']);
});

test('una consegna non si conferma se si risponde di no', async () => {
  const { s, chiamate } = stato({ chiediConferma: async () => false });
  await s.eseguiQuota(riga('consegna'));
  assert.equal(chiamate.length, 0);
});

test('conferma solo questo manda un incasso e il suo importo', async () => {
  const { s, chiamate } = stato();
  await s.confermaIncasso({ pagamentoId: 'p2', importo: 7, quota: { quota_effettiva: 7 } });
  assert.deepEqual(chiamate, [['trasferimento', ['p2'], 7]]);
});

test('Paga da una riga apre il foglio su quella persona e quelle quote', () => {
  const { s } = stato({ bloccaScrollApp() {} });
  const quota = (id, profilo, pct) => ({ id, pagamento_id: 'p' + id, profilo_id: profilo, quota_effettiva: 50, percentualeFatturata: pct, clienteNome: 'Cobiat', aChiNome: profilo });
  s.quoteDaTrasferire = [quota('q1', 'sara', 100), quota('q2', 'nicola', 0), quota('q3', 'nicola', 100)];
  const r = s.righeDaDare().find(x => x.pagamentoIds.includes('pq2'));
  s.apriFoglioConsegna(r);
  assert.equal(s.foglioConsegna.destinatarioId, 'nicola');
  assert.equal(s.foglioConsegna.tipo, 'C');
  assert.deepEqual(s.foglioConsegna.selezionate, ['q2']);
});

test('le righe admin non hanno azioni', () => {
  const { s } = stato();
  assert.equal(s.azioneQuota(riga('admin')), '');
});

test('quote miste: Paga ne preseleziona una sola, come il foglio', () => {
  const { s } = stato({ bloccaScrollApp() {} });
  const quota = id => ({ id, pagamento_id: 'p' + id, profilo_id: 'sara', quota_effettiva: 50, percentualeFatturata: 40, clienteId: 'c1', clienteNome: 'Cobiat', aChiNome: 'Sara' });
  s.quoteDaTrasferire = [quota('q1'), quota('q2')];
  s.apriFoglioConsegna(s.righeDaDare()[0]);
  assert.deepEqual(s.foglioConsegna.selezionate, ['q1']);
});

test('la scheda non cambia da sola mentre le liste si ricaricano', () => {
  const { s } = stato();
  s.quoteDaTrasferire = [{ id: 'q1', pagamento_id: 'p1', profilo_id: 'sara', quota_effettiva: 5 }];
  assert.equal(s.schedaQuote(), 'ric');
});
