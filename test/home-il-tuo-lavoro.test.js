const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  serieMensileDaRighe,
  sommaQuoteIncassate,
  confrontoPeriodoTrend
} = require('../js/app.js');

function meseCorrente(offset = 0) {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - offset, 15);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-15';
}

test('serieMensileDaRighe somma per mese sugli ultimi 12 mesi', () => {
  const serie = serieMensileDaRighe([
    { data: meseCorrente(0), valore: 100 },
    { data: meseCorrente(0), valore: 50 },
    { data: meseCorrente(2), valore: 30 }
  ]);

  assert.equal(serie.length, 12);
  assert.equal(serie[11].valore, 150);
  assert.equal(serie[9].valore, 30);
  assert.equal(serie[10].valore, 0);
});

test('serieMensileDaRighe ignora date fuori finestra, vuote e valori non numerici', () => {
  const serie = serieMensileDaRighe([
    { data: '2001-01-10', valore: 999 },
    { data: null, valore: 10 },
    { data: meseCorrente(1), valore: undefined }
  ]);

  assert.equal(serie.reduce((t, p) => t + p.valore, 0), 0);
});

test('sommaQuoteIncassate somma la quota effettiva di tutti gli anni', () => {
  assert.equal(sommaQuoteIncassate([
    { quota_effettiva: 200 },
    { quota_effettiva: '135.5' },
    { quota_effettiva: null }
  ]), 335.5);
  assert.equal(sommaQuoteIncassate(), 0);
});

test('confrontoPeriodoTrend confronta gli ultimi mesi con i mesi precedenti', () => {
  const serie = Array.from({ length: 12 }, (_, i) => ({ valore: i < 6 ? 100 : 150 }));
  const r = confrontoPeriodoTrend(serie, 6);

  assert.equal(r.totale, 900);
  assert.equal(r.precedente, 600);
  assert.equal(r.percento, 50);
});

test('confrontoPeriodoTrend con 12 mesi non ha un periodo precedente', () => {
  const serie = Array.from({ length: 12 }, () => ({ valore: 10 }));
  const r = confrontoPeriodoTrend(serie, 12);

  assert.equal(r.totale, 120);
  assert.equal(r.precedente, null);
  assert.equal(r.percento, null);
});

test('confrontoPeriodoTrend senza dati prima non inventa una percentuale', () => {
  const serie = Array.from({ length: 12 }, (_, i) => ({ valore: i < 6 ? 0 : 80 }));
  const r = confrontoPeriodoTrend(serie, 6);

  assert.equal(r.totale, 480);
  assert.equal(r.percento, null);
});
