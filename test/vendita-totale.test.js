const { test } = require('node:test');
const assert = require('node:assert');
require('../js/app.js');
const mixin = require('../js/app-vendita.js');

// Contesto minimo: catalogo finto e configurazione con dominio, email e sicurezza.
function contesto(cfg) {
  return {
    ...mixin,
    configurazioneVendita: () => cfg,
    valoreCanoneContrattoVendita: () => 750,
    catalogoPrezzi: () => ({
      formule: { mensile: { id: 'mensile', setup: 200 }, annuale: { id: 'annuale', setup: 0 } },
      sicurezza: { prezzo: 60 },
      annuali: {
        dominioIt: { prezzo: 30 },
        dominioCom: { prezzo: 40 },
        email5: { prezzo: 25 }
      }
    })
  };
}

test('il totale vendita include una tantum, dominio ed email annuali', () => {
  const c = contesto({
    formula: 'mensile', pacchetto_sicurezza: true, cliente_ha_dominio: false,
    dominio_it: 1, dominio_com: 0, email_5_caselle: 1, durata_contratto_anni: 2
  });
  // canone 750 + realizzazione 200 + sicurezza 60 + dominio 30 + email 25
  assert.strictEqual(c.totaleExtraVendita(), 315);
  assert.strictEqual(c.valoreTotaleContrattoStimatoVendita(), 1065);
});

test('il riepilogo separa una tantum e costi annuali a carico del cliente', () => {
  const c = contesto({
    formula: 'mensile', pacchetto_sicurezza: true, cliente_ha_dominio: false,
    dominio_it: 2, dominio_com: 0, email_5_caselle: 1
  });
  assert.deepStrictEqual(c.righeUnaTantumVendita(), [
    { descrizione: 'Realizzazione', importo: 200 },
    { descrizione: 'Sicurezza', importo: 60 }
  ]);
  assert.deepStrictEqual(c.righeAnnualiClienteVendita(), [
    { descrizione: 'Dominio .it x2', importo: 60 },
    { descrizione: 'Email 5 caselle', importo: 25 }
  ]);
});

test('se il cliente ha già il dominio non ci sono costi annuali', () => {
  const c = contesto({ formula: 'annuale', cliente_ha_dominio: true });
  assert.deepStrictEqual(c.righeAnnualiClienteVendita(), []);
});

test('le pagine prodotto: 12 mesi subito, nel totale extra e non nel canone', () => {
  const c = contesto({
    formula: 'mensile', pagine_prodotto: 30, cliente_ha_dominio: true, durata_contratto_anni: 1
  });
  // realizzazione 200 + 25 pagine a 1 euro e 5 a 0,75, per 12 mesi = 345
  assert.strictEqual(c.costoPagineProdottoVendita(), 345);
  assert.strictEqual(c.totaleExtraVendita(), 545);
  assert.deepStrictEqual(c.righeUnaTantumVendita(), [
    { descrizione: 'Realizzazione', importo: 200 },
    { descrizione: 'Pagine prodotto x30 (12 mesi)', importo: 345 }
  ]);
});

test('senza pagine prodotto nulla cambia', () => {
  const c = contesto({ formula: 'mensile', cliente_ha_dominio: true });
  assert.strictEqual(c.costoPagineProdottoVendita(), 0);
  assert.strictEqual(c.totaleExtraVendita(), 200);
});

test('aggiunta di sole pagine prodotto: niente canone ne setup, fasce sul totale del cliente', () => {
  const c = {
    ...contesto({
      tipo: 'pagine_prodotto', formula: 'mensile', cliente_ha_dominio: true,
      pagine_prodotto: 10, pagine_prodotto_esistenti: 20
    }),
    valoreCanoneContrattoVendita: mixin.valoreCanoneContrattoVendita
  };
  assert.strictEqual(c.valoreCanoneContrattoVendita(), 0);
  // 5 pagine a 1 euro e 5 a 0,75, per 12 mesi
  assert.strictEqual(c.costoPagineProdottoVendita(), 105);
  assert.strictEqual(c.totaleExtraVendita(), 105);
  assert.strictEqual(c.valoreTotaleContrattoStimatoVendita(), 105);
  assert.deepStrictEqual(c.righeUnaTantumVendita(), [
    { descrizione: 'Pagine prodotto x10 (12 mesi)', importo: 105 }
  ]);
});

function contestoSconto(cfg, lordo, formulaId = 'mensile') {
  const c = {
    ...mixin,
    configurazioneVendita: () => cfg,
    aggiornaConfigurazioneVendita() {},
    prezzoLordoRicorrenteVendita: () => lordo,
    catalogoPrezzi: () => ({ formule: { [formulaId]: { id: formulaId } } })
  };
  return c;
}

test('sconto percentuale: gli euro equivalenti sono mostrati sul canone del periodo e sul contratto', () => {
  const c = contestoSconto(
    { formula: 'mensile', sconto_tipo: 'percentuale', sconto_valore: 5, durata_contratto_anni: 2 },
    100
  );
  assert.strictEqual(c.scontoEuroPeriodoVendita(), 5);
  assert.strictEqual(c.scontoEuroSuffissoVendita(), '€/mese');
  assert.strictEqual(c.scontoEuroTotaleContrattoVendita(), 120);
});

test('scrivere gli euro rende lo sconto un importo fisso, limitato al canone', () => {
  const cfg = { formula: 'mensile', sconto_tipo: 'percentuale', sconto_valore: 5, durata_contratto_anni: 1 };
  const c = contestoSconto(cfg, 100);
  c.setScontoEuroVendita(12.345);
  assert.strictEqual(cfg.sconto_tipo, 'fisso');
  assert.strictEqual(cfg.sconto_valore, 12.35);
  c.setScontoEuroVendita(500);
  assert.strictEqual(cfg.sconto_valore, 100);
  c.setScontoEuroVendita(0);
  assert.strictEqual(cfg.sconto_tipo, '');
});

test('formula annuale: suffisso annuo e totale senza moltiplicare per 12', () => {
  const c = contestoSconto(
    { formula: 'annuale', sconto_tipo: 'fisso', sconto_valore: 50, durata_contratto_anni: 2 },
    600,
    'annuale'
  );
  assert.strictEqual(c.scontoEuroSuffissoVendita(), '€/anno');
  assert.strictEqual(c.scontoEuroTotaleContrattoVendita(), 100);
});

test('scadenza contratto: inizio piu anni di durata, 29/02 diventa 28/02', () => {
  const c = { ...mixin, configurazioneVendita: () => ({ data_attivazione: '2026-12-11', durata_contratto_anni: 2 }) };
  assert.strictEqual(c.dataScadenzaContrattoVendita(), '2028-12-11');
  const b = { ...mixin, configurazioneVendita: () => ({ data_attivazione: '2028-02-29', durata_contratto_anni: 1 }) };
  assert.strictEqual(b.dataScadenzaContrattoVendita(), '2029-02-28');
  const v = { ...mixin, configurazioneVendita: () => ({ data_attivazione: '', durata_contratto_anni: 1 }) };
  assert.strictEqual(v.dataScadenzaContrattoVendita(), '');
});

test('oggiIsoLocale restituisce una data AAAA-MM-GG', () => {
  assert.match(mixin.oggiIsoLocale(), /^\d{4}-\d{2}-\d{2}$/);
});

test('il testo dello sconto fisso e del prezzo concordato non dipende da this.formattaEuro', () => {
  const fisso = { ...mixin, configurazioneVendita: () => ({ sconto_tipo: 'fisso', sconto_valore: 12.5 }) };
  assert.match(fisso.scontoAttivoTestoVendita(), /^-12,50\s?€$/);
  const concordato = { ...mixin, configurazioneVendita: () => ({ sconto_tipo: 'prezzo_fisso', sconto_valore: 30 }) };
  assert.match(concordato.scontoAttivoTestoVendita(), /^Prezzo concordato 30,00\s?€$/);
});
