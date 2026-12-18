const { test } = require('node:test');
const assert = require('node:assert/strict');

const { appState } = require('../js/app.js');

function statoConClienti(clienti, venditeAttivePerCliente = {}) {
  const stato = appState();
  stato.isAdmin = false;
  stato.profilo = { ruolo: 'venditore' };
  stato.sessione = { user: { id: 'u1' } };
  stato.clienti = clienti.map(c => ({ venditore_id: 'u1', ...c }));
  stato.clientiDiretti = () => stato.clienti;
  stato.venditeAttivePerCliente = venditeAttivePerCliente;
  return stato;
}

test('conteggiLavoro conta ogni sito col suo stato: un cliente puo avere un sito pubblicato e uno in lavorazione', () => {
  const stato = statoConClienti(
    [
      { id: 'c1', stato: 'vinto', stato_produzione: 'in_lavorazione' },
      { id: 'c2', stato: 'vinto', stato_produzione: 'da_avviare' }
    ],
    {
      c1: [{ id: 'v1', stato_produzione: 'pubblicato' }, { id: 'v2', stato_produzione: 'in_lavorazione' }],
      c2: [{ id: 'v3', stato_produzione: 'da_avviare' }]
    }
  );

  assert.deepEqual(stato.conteggiLavoro(), { totale: 3, pubblicati: 1, lavorazione: 1, daIniziare: 1 });
});

test('conteggiLavoro: un sito senza stato proprio (dati vecchi) prende quello del cliente', () => {
  const stato = statoConClienti(
    [{ id: 'c1', stato: 'completato', stato_produzione: 'pubblicato' }],
    { c1: [{ id: 'v1' }, { id: 'v2' }] }
  );

  assert.deepEqual(stato.conteggiLavoro(), { totale: 2, pubblicati: 2, lavorazione: 0, daIniziare: 0 });
});

test('conteggiLavoro: i contatti non ancora convertiti non sono siti', () => {
  const stato = statoConClienti([
    { id: 'c1', stato: 'contattato' },
    { id: 'c2', stato: 'brief_mandato' },
    { id: 'c3', stato: 'perso' }
  ]);

  assert.equal(stato.conteggiLavoro().totale, 0);
});

test('conteggiLavoro: un cliente convertito senza contratti caricati vale 1 sito da iniziare', () => {
  const stato = statoConClienti([{ id: 'c1', stato: 'vinto', stato_produzione: 'da_avviare' }]);

  assert.deepEqual(stato.conteggiLavoro(), { totale: 1, pubblicati: 0, lavorazione: 0, daIniziare: 1 });
});

test('la tappa Da avviare si chiama Da iniziare', () => {
  const stato = appState();
  const stati = stato.statiProduzione();

  assert.equal(stati.find(s => s.valore === 'da_avviare').label, 'Da iniziare');
});

test('Andamento ha due schede, Venduto e Generato, anche per il developer', () => {
  const stato = appState();
  stato.profilo = { ruolo: 'developer' };

  assert.deepEqual(
    stato.metricheTrendVenditore().map(m => m.label),
    ['Venduto', 'Generato']
  );
  stato.profilo = { ruolo: 'venditore' };
  assert.deepEqual(
    stato.metricheTrendVenditore().map(m => m.label),
    ['Venduto', 'Generato']
  );
});

test('riquadroDataAgenda: rosso se in ritardo, nero oggi, blu se programmato', () => {
  const stato = appState();
  const oggi = stato.dataISOOggi();

  assert.equal(stato.riquadroDataAgenda({ data: stato.aggiungiGiorniISO(oggi, -3) }).tono, 'ritardo');
  assert.equal(stato.riquadroDataAgenda({ data: oggi }).tono, 'oggi');
  assert.equal(stato.riquadroDataAgenda({ data: stato.aggiungiGiorniISO(oggi, 4) }).tono, 'prossimo');
});

test('riquadroDataAgenda dà mese breve in maiuscolo e giorno senza zero iniziale', () => {
  const stato = appState();
  const r = stato.riquadroDataAgenda({ data: '2026-12-05' });

  assert.equal(r.mese, 'DIC');
  assert.equal(r.giorno, '5');
});
