const { test } = require('node:test');
const assert = require('node:assert/strict');

const { appState } = require('../js/app.js');

function statoConEventi(vista, eventi) {
  const stato = appState();
  stato.dataISOOggi = () => '2026-12-11';
  stato.eventiAgenda = () => eventi;
  stato.agendaVista = vista;
  stato.agendaDataSelezionata = '2026-12-11';
  return stato;
}

const ritardoContatto = { id: 'a', tipo: 'contatto', data: '2026-12-09', scaduto: true, titolo: 'Richiamare', clienteNome: 'Marco' };
const ritardoMancante = { id: 'b', tipo: 'mancante', data: '2026-12-08', scaduto: true, titolo: 'Rata 250 €', clienteNome: 'Elena' };
const vecchio = { id: 'c', tipo: 'mancante', data: '2026-11-17', scaduto: true, titolo: 'Rata 180 €', clienteNome: 'Smoky' };
const oggiRata = { id: 'd', tipo: 'rata', data: '2026-12-11', scaduto: false, titolo: 'Rata di 300 €', clienteNome: 'Laura' };
const oggiContatto = { id: 'e', tipo: 'contatto', data: '2026-12-11', scaduto: false, ora: '15:30', titolo: 'Bozza', clienteNome: 'Neri' };

test('vista Oggi: gruppi In ritardo e Oggi, senza gruppi vuoti', () => {
  const s = statoConEventi('oggi', [ritardoContatto, ritardoMancante, oggiRata, oggiContatto]);
  const gruppi = s.gruppiAgenda();
  assert.deepEqual(gruppi.map(g => [g.titolo, g.eventi.length, g.rosso]), [['In ritardo', 2, true], ['Oggi', 2, false]]);

  const soloOggi = statoConEventi('oggi', [oggiRata]);
  assert.deepEqual(soloOggi.gruppiAgenda().map(g => g.titolo), ['Oggi']);
});

test('vista Oggi: contatori in ritardo, oggi, da registrare', () => {
  const s = statoConEventi('oggi', [ritardoContatto, ritardoMancante, oggiRata, oggiContatto]);
  assert.deepEqual(s.contatoriAgenda().map(c => c.valore), [2, 2, 1]);
});

test('Non completate: divide arretrato recente e vecchio, contatori per tipo', () => {
  const s = statoConEventi('non_completate', [ritardoContatto, ritardoMancante, vecchio, oggiRata]);
  assert.deepEqual(s.gruppiAgenda().map(g => [g.titolo, g.eventi.length]), [['Ultimi 7 giorni', 2], ['Più vecchi', 1]]);
  assert.deepEqual(s.contatoriAgenda().map(c => c.valore), [3, 1, 2]);
});

test('Mese: un solo gruppo col giorno scelto, nessun contatore', () => {
  const s = statoConEventi('mese', [oggiRata, oggiContatto, ritardoContatto]);
  const gruppi = s.gruppiAgenda();
  assert.equal(gruppi.length, 1);
  assert.equal(gruppi[0].titolo, 'Venerdì 11 dicembre');
  assert.equal(gruppi[0].eventi.length, 2);
  assert.deepEqual(s.contatoriAgenda(), []);
});

test('sottotitolo: ora per i contatti di oggi; anzianita separata per quelli in ritardo', () => {
  const s = statoConEventi('oggi', []);
  assert.equal(s.sottotitoloEventoAgenda(oggiContatto), 'Bozza · 15:30');
  assert.equal(s.sottotitoloEventoAgenda(ritardoContatto), 'Richiamare');
  assert.equal(s.ritardoEventoAgenda(ritardoContatto), '2 giorni fa');
  assert.equal(s.ritardoEventoAgenda({ ...ritardoContatto, data: '2026-12-10' }), 'ieri');
  assert.equal(s.ritardoEventoAgenda(oggiContatto), '');
});

test('stato vuoto: Oggi propone il mese, le altre viste no', () => {
  assert.equal(statoConEventi('oggi', []).statoVuotoAgenda().azione, 'Vai al mese');
  assert.equal(statoConEventi('non_completate', []).statoVuotoAgenda().azione, '');
  assert.equal(statoConEventi('mese', []).statoVuotoAgenda().azione, '');
});
