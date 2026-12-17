const test = require('node:test');
const assert = require('node:assert/strict');

const mixin = require('../js/app-vendita.js');

function creaApp({ partecipanti, disponibili = [], esistenti = 20, quantita = 5 }) {
  const app = {
    ...mixin,
    venditaEconomicaForm: {
      partecipanti,
      venditoriDisponibili: disponibili,
      incassatoDa: null,
      importoVendita: 60,
      modalitaFatturazioneAdmin: 'nessuna',
      importoFatturatoAdmin: 0
    },
    modalitaEconomia: 'vendita',
    foglioPagine: { quantita, esistenti },
    riepilogoPagineProdottoCliente: () => ({ totale: esistenti })
  };
  app.aggiungiVenditoreTerzoEconomia = function (id) {
    const profilo = this.venditaEconomicaForm.venditoriDisponibili.find(p => p.id === id);
    if (!profilo) return;
    this.venditaEconomicaForm.partecipanti.push({
      id, nome: profilo.nome, ruolo: 'venditore', haVenduto: false,
      modalitaFatturazione: 'nessuna', faFattura: false
    });
  };
  app.impostaVenditoreEconomia = function (p) {
    this.venditaEconomicaForm.partecipanti.forEach(x => { x.haVenduto = x.id === p.id; });
    this.venditaEconomicaForm.incassatoDa = p.id;
  };
  return app;
}

const persona = (id, ruolo) => ({
  id, nome: id, ruolo, haVenduto: false, modalitaFatturazione: 'nessuna', faFattura: false
});

test('premuto da Alessandro su un cliente di Selim: il venditore resta Selim', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione')],
    disponibili: [{ id: 'selim', nome: 'Selim' }]
  });
  app.venditaEconomicaForm.partecipanti[0].haVenduto = true;

  assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'selim' }), true);

  const venditori = app.venditaEconomicaForm.partecipanti.filter(p => p.haVenduto);
  assert.deepEqual(venditori.map(p => p.id), ['selim']);
  assert.equal(app.venditaEconomicaForm.incassatoDa, 'selim');
});

test('cliente di un venditore gia tra i partecipanti: nessun doppione', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione'), persona('selim', 'venditore')]
  });
  assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'selim' }), true);
  assert.equal(app.venditaEconomicaForm.partecipanti.length, 3);
  assert.equal(app.venditaEconomicaForm.partecipanti.find(p => p.haVenduto).id, 'selim');
});

test('venditore del cliente sconosciuto: ritorna false, nessun fallback ad Alessandro', () => {
  const app = creaApp({ partecipanti: [persona('alessandro', 'referente')] });
  assert.equal(app.impostaVenditoreClientePagine({ venditore_id: 'fantasma' }), false);
  assert.equal(app.venditaEconomicaForm.partecipanti.some(p => p.haVenduto), false);
});

test('Fattura: Alessandro fattura tutto e ogni collaboratore fattura ad Alessandro', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('tomas', 'produzione'), persona('selim', 'venditore')]
  });
  app.impostaFatturazionePagine(true);

  const form = app.venditaEconomicaForm;
  assert.equal(form.modalitaFatturazioneAdmin, 'totale');
  assert.equal(form.importoFatturatoAdmin, 60);
  const collaboratori = form.partecipanti.filter(p => p.ruolo !== 'referente');
  assert.ok(collaboratori.every(p => p.modalitaFatturazione === 'totale' && p.faFattura === true));
});

test('Cash: nessuna fattura a nessun livello, anche dopo un Fattura', () => {
  const app = creaApp({
    partecipanti: [persona('alessandro', 'referente'), persona('selim', 'venditore')]
  });
  app.impostaFatturazionePagine(true);
  app.impostaFatturazionePagine(false);

  const form = app.venditaEconomicaForm;
  assert.equal(form.modalitaFatturazioneAdmin, 'nessuna');
  assert.equal(form.importoFatturatoAdmin, 0);
  assert.ok(form.partecipanti.every(p => p.modalitaFatturazione === 'nessuna' && !p.faFattura));
});

test('totale del foglio: 20 esistenti + 5 nuove = 5 a 1 euro per 12 mesi = 60 euro', () => {
  const app = creaApp({ partecipanti: [], esistenti: 20, quantita: 5 });
  assert.equal(app.totaleFoglioPagine(), 60);
});

test('totale del foglio a cavallo di due fasce: 24 esistenti + 5 = 1 a 1 + 4 a 0,75 = 48 euro', () => {
  const app = creaApp({ partecipanti: [], esistenti: 24, quantita: 5 });
  assert.equal(app.totaleFoglioPagine(), 48);
});

test('la quantita resta tra 1 e 500', () => {
  const app = creaApp({ partecipanti: [], quantita: 1 });
  app.cambiaQuantitaFoglioPagine(-1);
  assert.equal(app.foglioPagine.quantita, 1);
  app.foglioPagine.quantita = 500;
  app.cambiaQuantitaFoglioPagine(1);
  assert.equal(app.foglioPagine.quantita, 500);
});

test('il totale usa le pagine che il cliente ha gia, anche se non registrate', () => {
  const app = creaApp({ partecipanti: [], esistenti: 0, quantita: 30 });
  app.foglioPagine.esistenti = 20;
  assert.equal(app.totaleFoglioPagine(), 285);
  assert.deepEqual(
    app.dettaglioFoglioPagine().map(r => [r.da, r.a, r.prezzoMensile, r.importo]),
    [[21, 25, 1, 60], [26, 50, 0.75, 225]]
  );
});

test('le pagine gia presenti non vanno sotto zero ne sopra 500', () => {
  const app = creaApp({ partecipanti: [], esistenti: 0, quantita: 1 });
  app.cambiaEsistentiFoglioPagine(-1);
  assert.equal(app.foglioPagine.esistenti, 0);
  app.foglioPagine.esistenti = 500;
  app.cambiaEsistentiFoglioPagine(1);
  assert.equal(app.foglioPagine.esistenti, 500);
});

test('con il foglio aperto lo scroll dell app e bloccato, alla chiusura si sblocca', () => {
  const chiamate = [];
  const app = creaApp({ partecipanti: [], esistenti: 0, quantita: 5 });
  app.venditeClienteElenco = [{ id: 'v1' }];
  app.dataISOOggi = () => '2026-12-17';
  app.riepilogoPagineProdottoCliente = () => ({ totale: 0 });
  app.bloccaScrollApp = valore => chiamate.push(valore);

  app.apriFoglioPagineProdotto();
  assert.equal(app.foglioPagine.aperto, true);
  app.chiudiFoglioPagineProdotto();
  assert.equal(app.foglioPagine.aperto, false);
  assert.deepEqual(chiamate, [true, false]);
});

test('con il foglio aperto lo swipe di navigazione e disattivato', () => {
  const fs = require('node:fs');
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /this\.confermaEliminazione \|\|\s+this\.foglioPagine\?\.aperto\s+\) return;/);
});
