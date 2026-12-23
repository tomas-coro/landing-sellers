const { test } = require('node:test');
const assert = require('node:assert/strict');

const { appState } = require('../js/app.js');

// Canone mensile da 20 euro attivato il 23 settembre: a oggi (23 dicembre)
// sono dovuti ottobre, novembre e dicembre.
function mancanti(pagamenti, { oggi = '2026-12-23', isAdmin = true, cliente = {} } = {}) {
  const stato = appState();
  stato.dataISOOggi = () => oggi;
  stato.isAdmin = isAdmin;
  const { mesiCoperti, incassiLiberi } = stato.indicizzaPagamentiAgenda(
    pagamenti.map(p => ({ vendita_id: 'v1', stato: 'incassato', importo: 20, ...p }))
  );
  if (isAdmin) {
    stato.venditaIdPerClienteAdmin = { c1: 'v1' };
    stato.mesiCopertiPerVenditaAdmin = mesiCoperti;
    stato.incassiLiberiPerVenditaAdmin = incassiLiberi;
  } else {
    stato.pacchettoVenditaPerCliente = { c1: { venditaId: 'v1' } };
    stato.coperturaPagamentiAffidabile = true;
    stato.mesiCopertiPerVenditaVenditore = mesiCoperti;
    stato.incassiLiberiPerVenditaVenditore = incassiLiberi;
  }
  return stato.mesiNonRegistratiCliente({
    id: 'c1', periodicita_contratto: 'mensile',
    data_attivazione: '2026-09-23', importo_abbonamento: 20, ...cliente
  }).map(m => m.chiaveMese);
}

const vendita = { data_pagamento: '2026-09-23' };

test('un canone incassato il mese dopo chiude il mese arretrato (admin e venditore)', () => {
  const pagamenti = [vendita, { data_pagamento: '2026-10-23' }, { data_pagamento: '2026-12-10' }];
  for (const isAdmin of [true, false]) {
    assert.deepEqual(mancanti(pagamenti, { oggi: '2026-12-15', isAdmin }), []);
  }
});

test('due arretrati incassati lo stesso giorno chiudono due mesi', () => {
  assert.deepEqual(mancanti([
    vendita, { data_pagamento: '2026-12-23' }, { data_pagamento: '2026-12-23' }
  ]), ['2026-12']);
});

test('un solo incasso da tre canoni chiude tre mesi', () => {
  assert.deepEqual(mancanti([vendita, { data_pagamento: '2026-12-23', importo: 60 }]), []);
});

test('un anno incassato alla vendita non lascia mesi da registrare', () => {
  assert.deepEqual(mancanti([{ data_pagamento: '2026-09-20', importo: 240 }]), []);
});

test('la rata prevista incassata in ritardo resta legata alla sua scadenza', () => {
  assert.deepEqual(mancanti([
    vendita, { data_pagamento: '2026-10-23' },
    { data_scadenza: '2026-11-23', data_pagamento: '2026-12-10' }
  ], { oggi: '2026-12-15' }), []);
});

test('canone pagato qualche giorno prima, nel mese precedente', () => {
  assert.deepEqual(mancanti(
    [{ data_pagamento: '2026-11-01' }, { data_pagamento: '2026-11-30' }],
    { cliente: { data_attivazione: '2026-11-01' } }
  ), []);
});

test('gli arretrati veri restano: setup, acconti e pagamenti annullati non li chiudono', () => {
  // Setup + primo canone alla vendita: copre solo il primo periodo.
  assert.deepEqual(
    mancanti([{ data_pagamento: '2026-09-23', importo: 170 }]),
    ['2026-10', '2026-11', '2026-12']
  );
  // Un acconto vale solo per il mese in cui arriva.
  assert.deepEqual(
    mancanti([vendita, { data_pagamento: '2026-12-10', importo: 10 }]),
    ['2026-10', '2026-11']
  );
  assert.deepEqual(
    mancanti([vendita, { data_pagamento: '2026-12-10', stato: 'annullato' }]),
    ['2026-10', '2026-11', '2026-12']
  );
});

test('canone annuale rinnovato il mese dopo la scadenza', () => {
  assert.deepEqual(mancanti(
    [{ data_pagamento: '2025-11-20', importo: 240 }, { data_pagamento: '2026-12-05', importo: 240 }],
    { cliente: { periodicita_contratto: 'annuale', data_attivazione: '2025-11-20', importo_abbonamento: 240 } }
  ), []);
});

test('al rientro nell app ricarica Home e Agenda, mai con un modulo aperto', async () => {
  const stato = appState();
  let ricariche = 0;
  stato.aggiornaHomeInBackground = async () => { ricariche += 1; };
  stato.sessione = { user: { id: 'u1' } };

  for (const view of ['economia', 'scheda', 'login']) {
    stato.view = view;
    await stato.aggiornaAlRientro();
  }
  assert.equal(ricariche, 0);

  stato.view = 'agenda';
  await Promise.all([stato.aggiornaAlRientro(), stato.aggiornaAlRientro()]);
  await stato.aggiornaAlRientro();
  assert.equal(ricariche, 1, 'una sola ricarica, anche con eventi ravvicinati');
});

test('Home: una scadenza passata dice in ritardo, non oggi', () => {
  const stato = appState();
  stato.dataISOOggi = () => '2026-12-23';
  const testo = (tipo, data) => stato.descrizioneEventoHome({ tipo, data, titolo: 'Rata prevista · 200,00 €' });
  assert.equal(testo('rata', '2026-12-19'), 'Rata in ritardo · 4 giorni fa · 200,00 €');
  assert.equal(testo('rata', '2026-12-23'), 'Rata oggi · 200,00 €');
  assert.equal(testo('rata', '2026-12-24'), 'Rata domani · 200,00 €');
  assert.equal(testo('rinnovo', '2026-12-22'), 'Rinnovo in ritardo · ieri');
});
