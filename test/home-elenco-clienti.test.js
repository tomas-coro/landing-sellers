const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const mixin = require('../js/app-clienti.js');

const html = fs.readFileSync('index.html', 'utf8');

test('Home venditore: elenco nuovo, la vecchia card non copre piu la Home', () => {
  assert.match(html, /class="hc-list"[^>]*x-show="!isAdmin && view === 'lista' && clientiRecenti\(\)\.length > 0"/);
  assert.ok(html.includes("(!isAdmin && view === 'lista') ? [] :"));
  assert.ok(!html.includes("(!isAdmin && view === 'lista') ? clientiRecenti() :"));
});

test('la riga chiusa mostra fase, valore e pagato; niente menu ne venditore', () => {
  const riga = html.slice(html.indexOf('class="hc-head"'), html.indexOf('class="hc-body"'));
  assert.match(riga, /schedaClienteCompleta\(cliente\)\.statoLabel/);
  assert.match(riga, /valoreHomeCliente\(cliente\)/);
  assert.match(riga, /pagatoHomeCliente\(cliente\)/);
  assert.ok(!riga.includes('•••'));
  assert.ok(!riga.includes('Venditore'));
});

test('la riga aperta ha pipeline, pagato, prossima e i tre bottoni', () => {
  const corpo = html.slice(html.indexOf('class="hc-body"'), html.indexOf('class="hc-list"') + 6000);
  assert.match(corpo, /tappeHome\(\)/);
  assert.match(corpo, /class="hc-bar"/);
  assert.match(corpo, /PROSSIMA/);
  assert.match(corpo, /Chiama/);
  assert.match(corpo, /apriNotaRapidaCliente\(cliente\.id\)/);
  assert.match(corpo, /apriScheda\(cliente\.id\)/);
});

test('aprire una riga ne chiude un\'altra, tapparla di nuovo la chiude', () => {
  const s = { clienteHomeAperto: null };
  mixin.apriRigaHomeCliente.call(s, 'a');
  assert.equal(s.clienteHomeAperto, 'a');
  mixin.apriRigaHomeCliente.call(s, 'b');
  assert.equal(s.clienteHomeAperto, 'b');
  mixin.apriRigaHomeCliente.call(s, 'b');
  assert.equal(s.clienteHomeAperto, null);
});

test('la pipeline Home ha 5 tappe e la fase segue lo stato', () => {
  assert.equal(mixin.tappeHome().length, 5);
  assert.equal(mixin.tappaHomeCliente({ stato: 'vinto', stato_produzione: 'in_lavorazione' }), 4);
  assert.equal(mixin.tappaHomeCliente({ stato: 'acquisito' }), 2);
});

test('valore senza decimali, pagato con etichetta, prossima in ritardo segnalata', () => {
  const scheda = { totalePagamento: 648, valoreAnnuale: 0, incassato: 150, prossimaScadenza: { tipo: 'contatto', data: '2026-11-04' }, prossimaScadenzaInRitardo: true, prossimaScadenzaLabel: 'x' };
  const s = { schedaClienteCompleta: () => scheda };
  assert.match(mixin.valoreHomeCliente.call(s, {}), /648/);
  assert.ok(!mixin.valoreHomeCliente.call(s, {}).includes(','));
  assert.match(mixin.pagatoHomeCliente.call(s, {}), /150.*pagati/);
  assert.deepEqual(mixin.prossimaHomeCliente.call(s, {}), { testo: 'Contatto 04/11', ritardo: true });
  const vuota = { schedaClienteCompleta: () => ({ totalePagamento: 0, valoreAnnuale: 0, incassato: 0, prossimaScadenza: null }) };
  assert.equal(mixin.valoreHomeCliente.call(vuota, {}), '');
  assert.equal(mixin.pagatoHomeCliente.call(vuota, {}), '');
  assert.equal(mixin.prossimaHomeCliente.call(vuota, {}).testo, 'Nessuna');
});

test('gli importi della riga aperta sono senza decimali', () => {
  assert.ok(!mixin.euroHome(900).includes(','));
  assert.match(mixin.euroHome(1830), /1\.?830/);
  assert.ok(html.includes('euroHome(schedaClienteCompleta(cliente).incassato)'));
});

test('cambiando pagina le card Ultimi clienti tornano tutte chiuse', () => {
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /this\.\$watch\('view', \(\) => \{ this\.clienteHomeAperto = null; \}\);/);
});
