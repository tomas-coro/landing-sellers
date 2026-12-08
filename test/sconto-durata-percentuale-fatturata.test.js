const { test } = require('node:test');
const assert = require('node:assert');
const vendita = require('../js/app-vendita.js');
const economia = require('../js/app-economia.js');

function contesto() {
  return Object.assign(
    {
      scontoAutomaticoApplicato: 0,
      venditaEconomicaForm: {
        importoVendita: 1200,
        importoFatturatoAdmin: 0,
        percentualeFatturataAdmin: 0
      }
    },
    vendita,
    economia
  );
}

test('lo sconto automatico segue la durata: 2 anni 5%, 3 anni 10%, 4 anni 15%', () => {
  const ctx = contesto();
  const cfg = {};
  [[2, 5], [3, 10], [4, 15]].forEach(([anni, valore]) => {
    ctx.applicaScontoAutomaticoDurata(cfg, anni);
    assert.strictEqual(cfg.sconto_tipo, 'percentuale');
    assert.strictEqual(cfg.sconto_valore, valore);
    assert.strictEqual(cfg.sconto_durata_anni, null);
  });
});

test('tornando a 1 anno lo sconto automatico sparisce, quello modificato a mano resta', () => {
  const ctx = contesto();
  const cfg = {};
  ctx.applicaScontoAutomaticoDurata(cfg, 3);
  ctx.applicaScontoAutomaticoDurata(cfg, 1);
  assert.strictEqual(cfg.sconto_tipo, '');
  assert.strictEqual(cfg.sconto_valore, 0);

  ctx.applicaScontoAutomaticoDurata(cfg, 3);
  cfg.sconto_valore = 12;
  ctx.applicaScontoAutomaticoDurata(cfg, 1);
  assert.strictEqual(cfg.sconto_tipo, 'percentuale');
  assert.strictEqual(cfg.sconto_valore, 12);
});

test('percentuale fatturata e importo fatturato si calcolano a vicenda', () => {
  const ctx = contesto();
  ctx.venditaEconomicaForm.percentualeFatturataAdmin = 25;
  ctx.calcolaImportoFatturatoDaPercentuale();
  assert.strictEqual(ctx.venditaEconomicaForm.importoFatturatoAdmin, 300);

  ctx.venditaEconomicaForm.importoFatturatoAdmin = 450;
  ctx.calcolaPercentualeFatturataDaImporto();
  assert.strictEqual(ctx.venditaEconomicaForm.percentualeFatturataAdmin, 37.5);

  ctx.venditaEconomicaForm.percentualeFatturataAdmin = 150;
  ctx.calcolaImportoFatturatoDaPercentuale();
  assert.strictEqual(ctx.venditaEconomicaForm.importoFatturatoAdmin, 1200);
});
