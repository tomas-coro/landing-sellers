const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const economia = fs.readFileSync('js/app-economia.js', 'utf8');
const corpo = economia.match(/\n    azioniQuoteHome\(\) \{[\s\S]*?\n    \},/);

function stato({ trasferimenti = [], consegne = 0, totaleConferma = 0, rete = [], dare = [], totaleDare = 0 } = {}) {
  assert.ok(corpo, 'metodo azioniQuoteHome mancante');
  const s = new Function('return {' + corpo[0] + '}')();
  return Object.assign(s, {
    quoteReteDaConfermare: rete,
    trasferimentiDaConfermareRaggruppati: () => trasferimenti,
    numeroConsegneInArrivo: () => consegne,
    totaleQuoteDaConfermare: () => totaleConferma,
    quoteDaTrasferireRaggruppate: () => dare,
    totaleQuoteDaTrasferire: () => totaleDare
  });
}

test('senza quote la Home non mostra azioni', () => {
  assert.deepEqual(stato().azioniQuoteHome(), []);
});

test('prima confermare, poi dare, con le quote di rete nel conto', () => {
  const s = stato({ trasferimenti: [1, 2], consegne: 1, totaleConferma: 700, rete: [{ importo: '31.5' }], dare: [1], totaleDare: 120 });
  assert.deepEqual(s.azioniQuoteHome(), [
    { titolo: 'Da confermare · 4 quote', poi: 'conferma 4 quote', totale: 731.5 },
    { titolo: 'Da dare · 1 quota', poi: 'dai 1 quota', totale: 120 }
  ]);
});

test('una sola voce quando c e solo da dare', () => {
  assert.deepEqual(stato({ dare: [1, 2], totaleDare: 50 }).azioniQuoteHome(), [
    { titolo: 'Da dare · 2 quote', poi: 'dai 2 quote', totale: 50 }
  ]);
});
