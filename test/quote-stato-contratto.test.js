const test = require('node:test');
const assert = require('node:assert/strict');
const { appState } = require('../js/app.js');
const html = require('node:fs').readFileSync('index.html', 'utf8');
globalThis.formattaEuro ||= require('../js/validators.js').formattaEuro;

function stato() {
  const s = appState();
  s.statoContratti = {
    p1: { venditaId: 'v1', totale: 550, incassato: 200, mancaFatturato: 0, mancaCash: 350 },
    p2: { venditaId: 'v1', totale: 550, incassato: 550, mancaFatturato: 0, mancaCash: 0 },
    p3: { venditaId: 'v2', totale: 600, incassato: 100, mancaFatturato: 300, mancaCash: 200 },
    p4: { venditaId: 'v3', totale: 90, incassato: 40, mancaFatturato: null, mancaCash: null }
  };
  return s;
}

test('contratto: dice quanto manca e se e cash, da fatturare o entrambi', () => {
  const s = stato();
  const testo = id => s.testoMancante(s.statoContratti[id]).replace(/\u00a0/g, ' ');
  assert.equal(testo('p1'), 'Mancano 350,00 € in cash');
  assert.equal(testo('p2'), 'Con questa chiudi il contratto');
  assert.equal(testo('p3'), 'Mancano 500,00 € · 300,00 € da fatturare e 200,00 € cash');
  assert.equal(testo('p4'), 'Mancano 50,00 €');
});

test('contratto: un gruppo mostra un blocco per contratto, fermo all\'ultimo pagamento', () => {
  const s = stato();
  assert.deepEqual(s.contrattiDi(['p2', 'p1', 'p3', 'ignoto']).map(c => [c.venditaId, c.incassato]), [['v1', 550], ['v2', 100]]);
  assert.deepEqual(s.contrattiDi([]), []);
});

test('contratto: si carica dalla funzione del database e compare in registro e Quote', async () => {
  const s = appState();
  globalThis.window = { supabaseClient: { rpc: async () => ({ data: [{ pagamento_id: 'p1', vendita_id: 'v1', totale: '550.00', incassato: '200.00', manca_fatturato: '0', manca_cash: '350.00' }], error: null }) } };
  await s.caricaStatoContratti(['p1', 'p1', null]);
  delete globalThis.window;
  assert.equal(s.statoContratti.p1.mancaCash, 350);
  assert.equal(html.match(/in contrattiDi\(/g).length, 8);
});
