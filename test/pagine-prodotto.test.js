const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  segmentiPagine,
  costoCreazione,
  mesiTrascorsi,
  costoRinnovo,
  totalePagine,
  creaLotto
} = require('../js/pagine-prodotto.js');

test('30 pagine nuove: 25 a 1 euro e 5 a 0,75, 345 euro per 12 mesi', () => {
  const segmenti = segmentiPagine(0, 30);
  assert.deepEqual(segmenti, [
    { pagine: 25, prezzoMensile: 1 },
    { pagine: 5, prezzoMensile: 0.75 }
  ]);
  assert.equal(costoCreazione(segmenti), 345);
});

test('20 esistenti + 10 nuove: 5 a 1 euro e 5 a 0,75, 105 euro', () => {
  const segmenti = segmentiPagine(20, 10);
  assert.deepEqual(segmenti, [
    { pagine: 5, prezzoMensile: 1 },
    { pagine: 5, prezzoMensile: 0.75 }
  ]);
  assert.equal(costoCreazione(segmenti), 105);
});

test('bordi delle fasce: 25/26 e 50/51', () => {
  assert.deepEqual(segmentiPagine(0, 25), [{ pagine: 25, prezzoMensile: 1 }]);
  assert.deepEqual(segmentiPagine(25, 1), [{ pagine: 1, prezzoMensile: 0.75 }]);
  assert.deepEqual(segmentiPagine(49, 2), [
    { pagine: 1, prezzoMensile: 0.75 },
    { pagine: 1, prezzoMensile: 0.5 }
  ]);
  assert.deepEqual(segmentiPagine(60, 10), [{ pagine: 10, prezzoMensile: 0.5 }]);
});

test('0 pagine o valori non validi: nessun segmento, costo 0', () => {
  assert.deepEqual(segmentiPagine(0, 0), []);
  assert.deepEqual(segmentiPagine(5, -3), []);
  assert.deepEqual(segmentiPagine('x', 'y'), []);
  assert.equal(costoCreazione([]), 0);
});

test('mesi interi: 11/12/2026 -> 01/03/2027 sono 2', () => {
  assert.equal(mesiTrascorsi('2026-12-11', '2027-03-01'), 2);
  assert.equal(mesiTrascorsi('2026-06-01', '2027-03-01'), 9);
  assert.equal(mesiTrascorsi('2026-03-01', '2027-03-01'), 12);
  assert.equal(mesiTrascorsi('2026-12-01', '2027-03-01'), 3);
});

test('mesi trascorsi: mai sotto 0, mai sopra 12, date non valide = 0', () => {
  assert.equal(mesiTrascorsi('2027-04-01', '2027-03-01'), 0);
  assert.equal(mesiTrascorsi('2024-01-01', '2027-03-01'), 12);
  assert.equal(mesiTrascorsi('', '2027-03-01'), 0);
  assert.equal(mesiTrascorsi('2026-12-11', null), 0);
});

test('10 pagine create 3 mesi prima del rinnovo: 120 subito e 30 al rinnovo', () => {
  const lotto = creaLotto(0, 10, '2026-12-01');
  assert.equal(lotto.importoIniziale, 120);
  assert.equal(costoRinnovo([lotto], '2027-03-01'), 30);
});

test('1 e 2 mesi prima del rinnovo: 1 e 2 euro a pagina', () => {
  assert.equal(costoRinnovo([creaLotto(0, 1, '2027-02-01')], '2027-03-01'), 1);
  assert.equal(costoRinnovo([creaLotto(0, 1, '2027-01-01')], '2027-03-01'), 2);
});

test('lotto del 01/06/2026 (5 a 1 + 5 a 0,75): 78,75 al rinnovo del 01/03/2027', () => {
  const lotto = creaLotto(20, 10, '2026-06-01');
  assert.equal(costoRinnovo([lotto], '2027-03-01'), 78.75);
});

test('piu lotti: ognuno col suo prezzo bloccato e la sua data', () => {
  const a = creaLotto(0, 20, '2026-03-01');
  const b = creaLotto(totalePagine([a]), 10, '2026-06-01');
  assert.equal(totalePagine([a, b]), 30);
  assert.equal(costoRinnovo([a, b], '2027-03-01'), 240 + 78.75);
});

test('creaLotto salva data, pagine, segmenti e importo iniziale', () => {
  assert.deepEqual(creaLotto(20, 10, '2026-06-01'), {
    data: '2026-06-01',
    pagine: 10,
    segmenti: [
      { pagine: 5, prezzoMensile: 1 },
      { pagine: 5, prezzoMensile: 0.75 }
    ],
    importoIniziale: 105
  });
});
