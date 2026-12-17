const { test } = require('node:test');
const assert = require('node:assert/strict');

const { appState } = require('../js/app.js');

function statoConEventi(vista, eventi) {
  const stato = appState();
  stato.dataISOOggi = () => '2026-12-11';
  stato.eventiAgenda = () => eventi;
  stato.agendaVista = vista;
  return stato;
}

const ritardoContatto = { id: 'a', tipo: 'contatto', data: '2026-12-09', scaduto: true, titolo: 'Richiamare', clienteNome: 'Marco' };
const ritardoRata = { id: 'b', tipo: 'rata', data: '2026-12-08', scaduto: true, titolo: 'Rata 250 €', clienteNome: 'Elena' };
const oggiRata = { id: 'd', tipo: 'rata', data: '2026-12-11', scaduto: false, titolo: 'Rata di 300 €', clienteNome: 'Laura' };
const oggiContatto = { id: 'e', tipo: 'contatto', data: '2026-12-11', scaduto: false, ora: '15:30', titolo: 'Bozza', clienteNome: 'Neri' };
const domani = { id: 'f', tipo: 'contatto', data: '2026-12-12', scaduto: false, ora: '11:00', titolo: 'Mostrare il sito', clienteNome: 'Tarantella' };
const traDieci = { id: 'g', tipo: 'rinnovo', data: '2026-12-21', scaduto: false, titolo: 'Rinnovo contratto', clienteNome: 'Spazio52' };
const piuAvanti = { id: 'h', tipo: 'rata', data: '2027-01-07', scaduto: false, titolo: 'Rata 3 di 3', clienteNome: 'Smoky' };
const tutti = [ritardoRata, ritardoContatto, oggiRata, oggiContatto, domani, traDieci, piuAvanti];

test('Da fare: arretrato e oggi, mai il futuro, nell ordine ricevuto', () => {
  const s = statoConEventi('dafare', tutti);
  assert.deepEqual(s.eventiAgendaVisibili().map(e => e.id), ['b', 'a', 'd', 'e']);
});

test('In programma: solo da domani in poi', () => {
  const s = statoConEventi('programma', tutti);
  assert.deepEqual(s.eventiAgendaVisibili().map(e => e.id), ['f', 'g', 'h']);
});

test('contatori Da fare: scadute, oggi, totale', () => {
  const s = statoConEventi('dafare', tutti);
  assert.deepEqual(s.contatoriAgenda().map(c => [c.etichetta, c.valore, c.rosso]), [['scadute', 2, true], ['oggi', 2, false], ['totale', 4, false]]);
  assert.equal(statoConEventi('dafare', [oggiRata]).contatoriAgenda()[0].rosso, false);
});

test('contatori In programma: entro 7 giorni, più avanti, totale', () => {
  const s = statoConEventi('programma', tutti);
  assert.deepEqual(s.contatoriAgenda().map(c => c.valore), [1, 2, 3]);
});

test('riga data: scaduto con data e anzianita, oggi, domani, futuro', () => {
  const s = statoConEventi('dafare', []);
  assert.equal(s.dataEventoAgenda(ritardoContatto), 'Scaduto il 9 dic · 2 giorni fa');
  assert.equal(s.dataEventoAgenda(ritardoRata), 'Scaduta il 8 dic · 3 giorni fa');
  assert.equal(s.dataEventoAgenda({ ...ritardoContatto, data: '2026-12-10' }), 'Scaduto il 10 dic · ieri');
  assert.equal(s.dataEventoAgenda(oggiContatto), 'Oggi · 11 dic · 15:30');
  assert.equal(s.dataEventoAgenda(oggiRata), 'Oggi · 11 dic');
  assert.equal(s.dataEventoAgenda(domani), 'Domani · 12 dic · 11:00');
  assert.equal(s.dataEventoAgenda(traDieci), 'Lun 21 dic');
});

test('sottotitolo: senza ora, che sta nella riga data', () => {
  const s = statoConEventi('dafare', []);
  assert.equal(s.sottotitoloEventoAgenda(oggiContatto), 'Bozza');
});

test('stato vuoto diverso per le due schermate', () => {
  assert.equal(statoConEventi('dafare', []).statoVuotoAgenda().titolo, 'Tutto fatto');
  assert.equal(statoConEventi('programma', []).statoVuotoAgenda().titolo, 'Niente in programma');
});
