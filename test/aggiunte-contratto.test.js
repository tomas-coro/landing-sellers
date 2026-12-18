const test = require('node:test');
const assert = require('node:assert/strict');

const cliente = require('../js/app-cliente.js');
const vendita = require('../js/app-vendita.js');
const { creaLotto } = require('../js/pagine-prodotto.js');

const base = (id, durata = 1) => ({
  id,
  importo_vendita: 1800,
  configurazione_commerciale: { tipo: 'sito', data_attivazione: '2026-03-12', durata_contratto_anni: durata }
});

function aggiunta(id, baseId, sconto) {
  const lotto = creaLotto(0, 10, '2026-12-17', sconto);
  return {
    id,
    importo_vendita: 120,
    data_vendita: '2026-12-17',
    configurazione_commerciale: {
      tipo: 'pagine_prodotto',
      vendita_base_id: baseId,
      pagine_prodotto_lotti: [lotto]
    }
  };
}

function creaApp({ contratti, aggiunte, dataRinnovo = '2027-03-01' }) {
  return {
    ...vendita,
    ...cliente,
    venditeClienteElenco: contratti,
    venditePagineCliente: aggiunte,
    clienteSelezionato: () => ({ data_rinnovo: dataRinnovo }),
    formattaNumeroEuro: n => String(n)
  };
}

test('ogni aggiunta compare solo sotto il contratto a cui e legata', () => {
  const app = creaApp({
    contratti: [base('A'), base('B')],
    aggiunte: [aggiunta('x1', 'A'), aggiunta('x2', 'B'), aggiunta('x3', 'A')]
  });
  assert.deepEqual(app.aggiunteDelContratto({ id: 'A' }).map(a => a.id), ['x1', 'x3']);
  assert.deepEqual(app.aggiunteDelContratto({ id: 'B' }).map(a => a.id), ['x2']);
  assert.equal(app.totaleAggiunteDelContratto({ id: 'A' }), 240);
});

test('aggiunta senza collegamento: non finisce sotto nessun contratto', () => {
  const app = creaApp({ contratti: [base('A')], aggiunte: [aggiunta('x1', null)] });
  assert.deepEqual(app.aggiunteDelContratto({ id: 'A' }), []);
});

test('sconto per tutto il contratto: la fine mostrata e quella di oggi del contratto', () => {
  const sconto = { tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12', vendita_base_id: 'A' };
  const app = creaApp({ contratti: [base('A')], aggiunte: [aggiunta('x1', 'A', sconto)] });
  assert.equal(app.aggiunteDelContratto({ id: 'A' })[0].scontoRinnovi.fino_al, '2027-03-12');

  app.venditeClienteElenco = [base('A', 2)];
  assert.equal(app.aggiunteDelContratto({ id: 'A' })[0].scontoRinnovi.fino_al, '2028-03-12');
});

test('sconto solo su questo acquisto: nessuno sconto sui rinnovi mostrato', () => {
  const app = creaApp({
    contratti: [base('A')],
    aggiunte: [aggiunta('x1', 'A', { tipo: 'percentuale', valore: 10, rinnovi: false })]
  });
  assert.equal(app.aggiunteDelContratto({ id: 'A' })[0].scontoRinnovi, null);
});

test('riepilogo: il rinnovo segue la scadenza del contratto e marca le aggiunte legate', () => {
  const sconto = { tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12', vendita_base_id: 'A' };
  const app = creaApp({
    contratti: [base('A')],
    aggiunte: [aggiunta('x1', 'A', sconto), aggiunta('x2', 'sparito')],
    dataRinnovo: '2027-03-13'
  });
  const r = app.riepilogoPagineProdottoCliente();
  const scontata = r.lotti.find(l => l.venditaId === 'x1');
  const orfana = r.lotti.find(l => l.venditaId === 'x2');
  assert.equal(scontata.legata, true);
  assert.equal(orfana.legata, false);
  assert.equal(scontata.rinnovo, 20);

  app.venditeClienteElenco = [base('A', 2)];
  const dopo = app.riepilogoPagineProdottoCliente().lotti.find(l => l.venditaId === 'x1');
  assert.equal(dopo.rinnovo, 18);
});

test('contratto modificato (nuovo id): lo sconto segue il contratto scritto sulla riga, non la copia nel lotto', () => {
  const sconto = { tipo: 'percentuale', valore: 10, rinnovi: true, fino_al: '2027-03-12', vendita_base_id: 'vecchio' };
  const app = creaApp({
    contratti: [base('nuovo', 2)],
    aggiunte: [aggiunta('x1', 'nuovo', sconto)],
    dataRinnovo: '2027-03-13'
  });
  assert.equal(app.aggiunteDelContratto({ id: 'nuovo' })[0].scontoRinnovi.fino_al, '2028-03-12');
  const lotto = app.riepilogoPagineProdottoCliente().lotti[0];
  assert.equal(lotto.legata, true);
  assert.equal(lotto.rinnovo, 18);
});
