const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  segmentiPagine,
  costoCreazione,
  mesiTrascorsi,
  costoRinnovo,
  totalePagine,
  dettaglioScaglioni,
  creaLotto,
  scontoPagine,
  prezzoPagineScontato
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
    esistenti: 20,
    segmenti: [
      { pagine: 5, prezzoMensile: 1 },
      { pagine: 5, prezzoMensile: 0.75 }
    ],
    importoIniziale: 105
  });
});

test('pagine gia esistenti non registrate restano contate nel totale', () => {
  const a = creaLotto(20, 30, '2026-12-17');
  assert.equal(totalePagine([a]), 50);
  const b = creaLotto(totalePagine([a]), 10, '2026-12-20');
  assert.equal(totalePagine([a, b]), 60);
});

test('lotti vecchi senza il campo esistenti: conta solo la somma delle pagine', () => {
  assert.equal(totalePagine([{ pagine: 20 }, { pagine: 10 }]), 30);
});

test('dettaglio scaglioni: da quale pagina a quale, prezzo e importo a 12 mesi', () => {
  assert.deepEqual(dettaglioScaglioni(20, 35), [
    { da: 21, a: 25, pagine: 5, prezzoMensile: 1, importo: 60 },
    { da: 26, a: 50, pagine: 25, prezzoMensile: 0.75, importo: 225 },
    { da: 51, a: 55, pagine: 5, prezzoMensile: 0.5, importo: 30 }
  ]);
  assert.deepEqual(dettaglioScaglioni(0, 0), []);
});

test('sconto percentuale: 10% su 60 euro e 6 euro', () => {
  assert.equal(scontoPagine(60, { tipo: 'percentuale', valore: 10 }), 6);
  assert.equal(prezzoPagineScontato(60, { tipo: 'percentuale', valore: 10 }), 54);
});

test('sconto in euro: tolto dal listino, mai oltre il listino', () => {
  assert.equal(scontoPagine(60, { tipo: 'fisso', valore: 15 }), 15);
  assert.equal(scontoPagine(60, { tipo: 'fisso', valore: 500 }), 60);
});

test('prezzo finale 45 su 60: sconto 15, il cliente paga 45', () => {
  assert.equal(scontoPagine(60, { tipo: 'prezzo_fisso', valore: 45 }), 15);
  assert.equal(prezzoPagineScontato(60, { tipo: 'prezzo_fisso', valore: 45 }), 45);
});

test('prezzo finale sopra il listino o vuoto: nessuno sconto, mai un aumento', () => {
  assert.equal(prezzoPagineScontato(60, { tipo: 'prezzo_fisso', valore: 80 }), 60);
  assert.equal(prezzoPagineScontato(60, { tipo: 'prezzo_fisso', valore: 0 }), 60);
  assert.equal(prezzoPagineScontato(60, { tipo: 'prezzo_fisso', valore: '' }), 60);
});

test('sconto assente, tipo ignoto o percentuale oltre 100: listino invariato', () => {
  assert.equal(prezzoPagineScontato(60, null), 60);
  assert.equal(prezzoPagineScontato(60, { tipo: '', valore: 10 }), 60);
  assert.equal(prezzoPagineScontato(60, { tipo: 'percentuale', valore: 150 }), 60);
  assert.equal(prezzoPagineScontato(60, { tipo: 'percentuale', valore: -5 }), 60);
});

test('lotto senza sconto: stessa forma di prima, nessun campo in piu', () => {
  assert.equal('scontoRinnovi' in creaLotto(0, 10, '2026-12-01'), false);
  assert.equal('scontoRinnovi' in creaLotto(0, 10, '2026-12-01', { tipo: 'percentuale', valore: 10, rinnovi: false }), false);
});

test('lotto con sconto solo su questo acquisto: importo iniziale a listino, rinnovo a listino', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', { tipo: 'percentuale', valore: 10, rinnovi: false });
  assert.equal(lotto.importoIniziale, 120);
  assert.equal(costoRinnovo([lotto], '2027-03-01'), 30);
});

test('sconto anche sui rinnovi: 10% fino al 12/03/2027, rinnovo di 30 euro scende a 27', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', {
    tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12'
  });
  assert.deepEqual(lotto.scontoRinnovi, { percentuale: 10, fino_al: '2027-03-12' });
  assert.equal(costoRinnovo([lotto], '2027-03-01'), 27);
});

test('sconto sui rinnovi dopo la scadenza del contratto base: torna a listino', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', {
    tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12'
  });
  assert.equal(costoRinnovo([lotto], '2027-03-12'), 27);
  assert.equal(costoRinnovo([lotto], '2027-03-13'), 30);
});

test('prezzo finale sui rinnovi diventa percentuale: 90 su 120 e 25%, rinnovo proporzionale', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', {
    tipo: 'prezzo_fisso', valore: 90, rinnovi: true, fino_al: '2028-01-01'
  });
  assert.equal(lotto.scontoRinnovi.percentuale, 25);
  assert.equal(costoRinnovo([lotto], '2027-03-01'), 22.5);
});

test('sconto sui rinnovi senza data di scadenza: non si applica mai in silenzio', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', { tipo: 'percentuale', valore: 10, rinnovi: true });
  assert.equal('scontoRinnovi' in lotto, false);
  assert.equal(costoRinnovo([lotto], '2027-03-01'), 30);
});

const scontoDieciLegato = {
  tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12', vendita_base_id: 'base-1'
};

test('sconto legato al contratto: ricorda quale contratto, oltre alla data di quel momento', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', scontoDieciLegato);
  assert.deepEqual(lotto.scontoRinnovi, {
    percentuale: 10, fino_al: '2027-03-12', vendita_base_id: 'base-1'
  });
});

test('sconto legato al contratto: la scadenza si legge dal contratto, non dalla data copiata', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', scontoDieciLegato);
  const prolungato = id => (id === 'base-1' ? '2028-03-12' : undefined);
  assert.equal(costoRinnovo([lotto], '2027-03-13'), 30);
  assert.equal(costoRinnovo([lotto], '2027-03-13', prolungato), 27);
  assert.equal(costoRinnovo([lotto], '2028-03-13', prolungato), 120);
});

test('sconto legato a un contratto senza scadenza: vale finche il contratto e attivo', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', {
    tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '', vendita_base_id: 'base-1'
  });
  assert.deepEqual(lotto.scontoRinnovi, { percentuale: 10, vendita_base_id: 'base-1' });
  const senzaScadenza = id => (id === 'base-1' ? '' : undefined);
  assert.equal(costoRinnovo([lotto], '2031-03-01', senzaScadenza), 108);
  assert.equal(costoRinnovo([lotto], '2027-03-01', senzaScadenza), 27);
});

test('sconto legato a un contratto che non si trova piu: si usa la data salvata', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', scontoDieciLegato);
  const introvabile = () => undefined;
  assert.equal(costoRinnovo([lotto], '2027-03-12', introvabile), 27);
  assert.equal(costoRinnovo([lotto], '2027-03-13', introvabile), 30);
});

test('sconto legato senza data e contratto introvabile: nessuno sconto, mai in silenzio', () => {
  const lotto = creaLotto(0, 10, '2026-12-01', {
    tipo: 'percentuale', valore: 10, rinnovi: true, vendita_base_id: 'base-1'
  });
  assert.equal(costoRinnovo([lotto], '2027-03-01', () => undefined), 30);
});
