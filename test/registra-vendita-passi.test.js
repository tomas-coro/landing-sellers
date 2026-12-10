const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = global;
require('../js/catalogo-prezzi.js');
const { appState } = require('../js/app.js');

const radice = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(radice, 'index.html'), 'utf8');
const sorgenteEconomia = fs.readFileSync(path.join(radice, 'js/app-economia.js'), 'utf8');

function statoVendita() {
  const stato = appState();
  stato.modalitaEconomia = 'vendita';
  stato.view = 'economia';
  stato.mostraToast = () => {};
  stato.scorriEconomiaA = () => {};
  return stato;
}

function messaggiDiValidazione() {
  const inizio = sorgenteEconomia.indexOf('validaVenditaEconomica() {');
  const fine = sorgenteEconomia.indexOf('partecipantiPerMotoreRataEconomia()', inizio);
  const corpo = sorgenteEconomia.slice(inizio, fine);
  const messaggi = [];
  const ritorni = corpo.matchAll(/return\s*\(?\s*((?:'(?:[^'\\]|\\.)*'\s*\+?\s*)+)\)?\s*;/g);
  for (const r of ritorni) {
    const testo = [...r[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)]
      .map(m => m[1].replace(/\\'/g, "'"))
      .join('');
    if (testo) messaggi.push(testo);
  }
  return messaggi;
}

test('ogni messaggio di validaVenditaEconomica porta a un passo', () => {
  const stato = statoVendita();
  const messaggi = messaggiDiValidazione();

  assert.ok(messaggi.length >= 12, 'ho trovato solo ' + messaggi.length + ' messaggi: la lettura del sorgente non funziona piu');
  for (const messaggio of messaggi) {
    const passo = stato.passoPerErroreVendita(messaggio);
    assert.ok(passo >= 1 && passo <= 6, 'Nessun passo per: ' + messaggio);
  }
});

test('i messaggi cadono nel passo che contiene il campo da correggere', () => {
  const stato = statoVendita();
  const passo = m => stato.passoPerErroreVendita(m);

  assert.equal(passo('Seleziona un cliente.'), 1);
  assert.equal(passo("L'importo della vendita deve essere maggiore di zero."), 2);
  assert.equal(passo('Indica chi ha effettuato la vendita.'), 4);
  assert.equal(passo('La parte fatturata da Alessandro deve essere maggiore di 0 e minore del totale vendita.'), 4);
  assert.equal(passo('La somma delle rate deve coincidere con il totale vendita.'), 5);
  assert.equal(passo('Seleziona il metodo di pagamento.'), 5);
  assert.equal(passo('Indica chi ha incassato.'), 5);
  assert.equal(passo('Messaggio mai visto'), null);
});

test('mostraErroreEconomia porta al passo dell errore solo in vendita', () => {
  const vendita = statoVendita();
  vendita.passoVendita = 6;
  vendita.mostraErroreEconomia('Le rate devono concludersi entro sei mesi dalla vendita.');
  assert.equal(vendita.passoVendita, 5);
  assert.equal(vendita.erroreEconomia, 'Le rate devono concludersi entro sei mesi dalla vendita.');

  const incasso = statoVendita();
  incasso.modalitaEconomia = 'incasso';
  incasso.passoVendita = 6;
  incasso.mostraErroreEconomia('Seleziona il metodo di pagamento.');
  assert.equal(incasso.passoVendita, 6);
});

test('senza cliente non si esce dal passo 1', () => {
  const stato = statoVendita();
  stato.clienteEconomiaSelezionato = null;

  stato.vaiAlPassoVendita(3);

  assert.equal(stato.passoVendita, 1);
  assert.equal(stato.erroreEconomia, 'Seleziona un cliente.');
});

test('con il cliente scelto Avanti e Indietro scorrono i 6 passi', () => {
  const stato = statoVendita();
  stato.clienteEconomiaSelezionato = { id: 'c1', nome: 'Bar Sport' };
  stato.passoVendita = 1;

  for (let i = 2; i <= 6; i++) {
    stato.avantiVendita();
    assert.equal(stato.passoVendita, i);
  }
  stato.indietroVendita();
  assert.equal(stato.passoVendita, 5);
  stato.vaiAlPassoVendita(99);
  assert.equal(stato.passoVendita, 6);
  stato.vaiAlPassoVendita(-4);
  assert.equal(stato.passoVendita, 1);
});

test('Avanti al passo 6 salva la vendita, non cambia passo', async () => {
  const stato = statoVendita();
  stato.clienteEconomiaSelezionato = { id: 'c1', nome: 'Bar Sport' };
  stato.passoVendita = 6;
  let salvata = 0;
  stato.salvaEconomia = () => { salvata += 1; };

  await stato.avantiVendita();

  assert.equal(salvata, 1);
  assert.equal(stato.passoVendita, 6);
});

test('in modalita incasso tutte le sezioni restano visibili', () => {
  const stato = statoVendita();
  stato.modalitaEconomia = 'incasso';
  stato.passoVendita = 4;

  for (let n = 1; n <= 6; n++) assert.equal(stato.inPassoVendita(n), true);

  stato.modalitaEconomia = 'vendita';
  assert.equal(stato.inPassoVendita(4), true);
  assert.equal(stato.inPassoVendita(2), false);
});

test('il cliente scelto dalla lista resta al passo 1, quello scelto altrove va al passo 2', async () => {
  const cliente = { id: 'c1', nome: 'Bar Sport' };
  global.requestAnimationFrame = () => {};

  const dallaLista = statoVendita();
  dallaLista.aggiornaConfigurazioneVendita = () => {};
  dallaLista.aggiornaSnapshotEconomia = () => {};
  dallaLista.chiediConferma = async () => true;
  await dallaLista.selezionaClienteEconomia(cliente, { restaNelPasso: true });
  assert.equal(dallaLista.clienteEconomiaSelezionato, cliente);
  assert.equal(dallaLista.passoVendita, 1);

  const dallaScheda = statoVendita();
  dallaScheda.aggiornaConfigurazioneVendita = () => {};
  dallaScheda.aggiornaSnapshotEconomia = () => {};
  dallaScheda.chiediConferma = async () => true;
  await dallaScheda.selezionaClienteEconomia(cliente);
  assert.equal(dallaScheda.passoVendita, 2);
});

test('lo swipe cambia passo solo se e orizzontale e abbastanza lungo', () => {
  const stato = statoVendita();

  assert.equal(stato.esitoSwipePassoVendita(-120, 10), 'avanti');
  assert.equal(stato.esitoSwipePassoVendita(120, -10), 'indietro');
  assert.equal(stato.esitoSwipePassoVendita(-40, 0), null);
  assert.equal(stato.esitoSwipePassoVendita(-100, 90), null);
  assert.equal(stato.esitoSwipePassoVendita(0, 0), null);
});

test('lo swipe parte solo da punti sicuri e non da campi di testo', () => {
  const stato = statoVendita();
  const tocco = { clientX: 300, clientY: 400 };
  const evento = (cercato) => ({
    touches: [tocco],
    target: { closest: () => cercato }
  });

  stato.inizioSwipePassoVendita(evento(null));
  assert.equal(stato.swipePassoX, 300);

  stato.inizioSwipePassoVendita(evento({}));
  assert.equal(stato.swipePassoX, null);

  stato.dettaglioVenditaAperto = true;
  stato.inizioSwipePassoVendita(evento(null));
  assert.equal(stato.swipePassoX, null);
});

test('il pop-up Dettaglio ha i 7 blocchi e riusa i totali esistenti', () => {
  const stato = statoVendita();
  stato.catalogoPrezzi = () => global.window.CATALOGO_PREZZI_LE;
  stato.venditaEconomicaForm.partecipanti = [
    { id: 'a', nome: 'Alessandro', ruolo: 'referente', modalitaFatturazione: 'totale', haVenduto: false },
    { id: 't', nome: 'Tomas', ruolo: 'produzione', modalitaFatturazione: 'nessuna', haVenduto: true }
  ];
  const cfg = stato.configurazioneVendita();
  stato.setDurataContrattoVendita(3);
  cfg.pacchetto_sicurezza = true;
  stato.aggiornaConfigurazioneVendita();

  const d = stato.dettaglioVendita();

  assert.equal(d.totale, stato.venditaEconomicaForm.importoVendita);
  assert.equal(d.canoneListino, stato.prezzoLordoRicorrenteVendita());
  assert.equal(d.contratto.canoneContratto, stato.valoreCanoneContrattoVendita());
  assert.equal(d.extra.totale, stato.totaleExtraVendita());
  assert.equal(d.sconto.attivo, true);
  assert.equal(d.sconto.automatico, true);
  assert.ok(d.sconto.risparmio > 0);
  assert.equal(d.costi.totale, stato.totaleCostiEconomia());
  assert.equal(d.quote.persone.length, 2);
  assert.equal(d.pagamento.rateizzato, false);

  const sommaListino = d.listino.reduce((t, r) => t + r.importo, 0);
  assert.equal(Math.round(sommaListino * 100), Math.round(d.canoneListino * 100));
});

test('il markup: barra di salto, barra fissa e pop-up ci sono, incasso non e nascosto', () => {
  assert.match(html, /class="vendita-jump vendita-no-swipe"/);
  assert.match(html, /class="vendita-bar"/);
  assert.match(html, /aria-label="Dettaglio vendita"/);
  assert.match(html, /1 · Canone di listino/);
  assert.match(html, /7 · Pagamento/);
  assert.match(html, /dettaglioVenditaAperto\) \? 'hidden'/);

  assert.doesNotMatch(html, /class="economy-workflow"/);
  assert.match(html, /<section class="economy-card economy-card-client" x-show="inPassoVendita\(1\)">/);
  assert.match(html, /modalitaEconomia === 'vendita' && passoVendita === 2/);
  assert.match(html, /modalitaEconomia === 'vendita' && passoVendita === 3/);
  assert.match(html, /modalitaEconomia === 'vendita' && passoVendita === 4/);
  assert.match(html, /inPassoVendita\(5\)/);
  assert.match(html, /modalitaEconomia === 'vendita' && passoVendita === 6/);
  assert.match(html, /economy-card economy-card-sale-picker/);
  assert.match(html, /payment-history-panel/);
});
