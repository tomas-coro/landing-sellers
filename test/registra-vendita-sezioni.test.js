const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const mixin = require('../js/app-vendita.js');

const html = fs.readFileSync('index.html', 'utf8');
const passo = html.slice(html.indexOf('<!-- COSA STAI VENDENDO -->'), html.indexOf('<!-- SELEZIONE VENDITA DA INCASSARE -->'));
const barra = html.slice(html.indexOf('<!-- REGISTRA VENDITA: barra fissa'), html.indexOf('<!-- REGISTRA VENDITA: pop-up Dettaglio'));

function stato(cfg = {}) {
  return Object.assign(Object.create(mixin), {
    sezioneVendita: 'pacchetto',
    formattaEuro: (n) => n + ' €',
    configurazioneVendita() {
      return Object.assign({
        formula: 'mensile', upgrade: [], pagine_extra: 0, lingue_extra: 0,
        durata_contratto_anni: 1, data_attivazione: '', nome_vendita: '',
        cliente_ha_dominio: true, dominio_it: 0, dominio_com: 0, email_5_caselle: 0,
        sconto_tipo: '', sconto_valore: 0, pacchetto_sicurezza: false
      }, cfg);
    }
  });
}

test('il passo Vendita ha le 5 sezioni nell\'ordine del mockup 43', () => {
  const titoli = [...passo.matchAll(/class="vs-sez-titolo">([^<]+)</g)].map(m => m[1]);
  assert.deepEqual(titoli, ['Pacchetto', 'Extra', 'Contratto', 'Dominio e posta', 'Sconto']);
});

test('nessuna funzione persa: ogni controllo di prima e ancora nel passo Vendita', () => {
  [
    'selezionaFormulaVendita(\'mensile\')', 'selezionaFormulaVendita(\'annuale\')',
    'toggleUpgradeVendita(u.id)', 'pagine_extra', 'lingue_extra',
    'setDurataContrattoVendita', 'data_attivazione', 'nome_vendita',
    'cliente_ha_dominio', 'dominio_it', 'dominio_com', 'email_5_caselle',
    'sconto_tipo', 'sconto_valore', 'setDurataScontoVendita', 'pacchetto_sicurezza'
  ].forEach(voce => assert.ok(passo.includes(voce), voce));
});

test('una sezione alla volta: aprire la stessa la chiude, un\'altra sostituisce', () => {
  const s = stato();
  s.apriSezioneVendita('extra');
  assert.equal(s.sezioneVendita, 'extra');
  s.apriSezioneVendita('sconto');
  assert.equal(s.sezioneVendita, 'sconto');
  s.apriSezioneVendita('sconto');
  assert.equal(s.sezioneVendita, '');
});

test('pallino e riassunto seguono la configurazione', () => {
  const base = stato();
  ['pacchetto', 'extra', 'contratto', 'dominio', 'sconto'].forEach(id => assert.equal(base.sezioneVenditaModificata(id), false, id));
  assert.equal(base.riassuntoSezioneVendita('extra'), 'Nessuno');
  assert.equal(base.riassuntoSezioneVendita('sconto'), 'Nessuno');

  const s = stato({ formula: 'annuale', upgrade: ['a', 'b'], pacchetto_sicurezza: true, durata_contratto_anni: 3,
    cliente_ha_dominio: false, dominio_it: 1, sconto_tipo: 'percentuale', sconto_valore: 10 });
  ['pacchetto', 'extra', 'contratto', 'dominio', 'sconto'].forEach(id => assert.equal(s.sezioneVenditaModificata(id), true, id));
  assert.equal(s.riassuntoSezioneVendita('pacchetto'), 'Start annuale');
  assert.equal(s.riassuntoSezioneVendita('extra'), '3 scelti');
  assert.equal(s.riassuntoSezioneVendita('contratto'), '3 anni');
  assert.equal(s.riassuntoSezioneVendita('dominio'), 'Da acquistare · 1 voce');
  assert.equal(s.scontoAttivoTestoVendita(), '-10%');
});

test('la barra fissa nel passo 1: niente totale e Avanti spento senza cliente', () => {
  assert.match(barra, /nascosto: passoVendita === 1/);
  assert.match(barra, /:disabled="!clienteEconomiaSelezionato \|\| passoVendita === 1"/);
  assert.match(barra, /passoVendita === 1 && !clienteEconomiaSelezionato/);
});
