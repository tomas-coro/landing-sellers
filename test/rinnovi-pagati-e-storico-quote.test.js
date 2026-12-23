const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const { appState } = require('../js/app.js');

function stato(pagamenti, { isAdmin = false, affidabile = true, oggi = '2026-12-23' } = {}) {
  const s = appState();
  s.dataISOOggi = () => oggi;
  s.isAdmin = isAdmin;
  s.puoRicontattareCliente = () => false;
  s.adminVenditoriPerId = {};
  const c = s.indicizzaPagamentiAgenda(
    pagamenti.map(p => ({ vendita_id: 'v1', stato: 'incassato', importo: 20, ...p }))
  );
  const lato = isAdmin ? 'Admin' : 'Venditore';
  s['mesiCopertiPerVendita' + lato] = c.mesiCoperti;
  s['incassiLiberiPerVendita' + lato] = c.incassiLiberi;
  s['mesiPrevistiPerVendita' + lato] = c.mesiPrevisti;
  s.pacchettoVenditaPerCliente = { c1: { venditaId: 'v1' } };
  s.venditaIdPerClienteAdmin = { c1: 'v1' };
  s.coperturaPagamentiAffidabile = affidabile;
  s.clienti = s.adminClienti = [cliente];
  s.clientiDiretti = () => s.clienti;
  return s;
}

const cliente = {
  id: 'c1', nome: 'Panificio', periodicita_contratto: 'mensile',
  data_attivazione: '2026-10-30', data_rinnovo: '2026-12-30', importo_abbonamento: 20
};
const inRegola = [{ data_pagamento: '2026-10-30' }, { data_pagamento: '2026-11-30' }];
const rinnovo = s => s.eventiAgenda().find(e => e.tipo === 'rinnovo')?.data;

test('rinnovo di dicembre pagato in anticipo: esce da Home e si passa a gennaio', () => {
  for (const isAdmin of [false, true]) {
    const s = stato([...inRegola, { data_pagamento: '2026-12-10' }], { isAdmin });
    assert.equal(rinnovo(s), '2027-01-30');
    assert.equal(s.eventiOggiHome().length, 0);
    assert.equal(s.prossimaScadenzaCliente(cliente).data, '2027-01-30');
  }
});

test('rinnovo non pagato: resta in Home', () => {
  const s = stato(inRegola);
  assert.equal(rinnovo(s), '2026-12-30');
  assert.equal(s.eventiOggiHome().length, 1);
});

test('un incasso di dicembre che salda novembre non nasconde il rinnovo di dicembre', () => {
  assert.equal(rinnovo(stato([inRegola[0], { data_pagamento: '2026-12-10' }])), '2026-12-30');
});

test('una rata solo prevista non vale come pagata; dati non caricati: nessuna modifica', () => {
  assert.equal(rinnovo(stato([...inRegola, { stato: 'previsto', data_scadenza: '2026-12-30' }])), '2026-12-30');
  assert.equal(rinnovo(stato([...inRegola, { data_pagamento: '2026-12-10' }], { affidabile: false })), '2026-12-30');
});

test('un acconto o una data di rinnovo fuori ciclo non nascondono il rinnovo', () => {
  assert.equal(rinnovo(stato([...inRegola, { data_pagamento: '2026-12-10', importo: 10 }])), '2026-12-30');
  const s = stato([{ data_pagamento: '2026-08-15', importo: 240 }]);
  s.clienti = [{ ...cliente, periodicita_contratto: 'annuale', importo_abbonamento: 240, data_attivazione: '2026-08-15' }];
  assert.equal(rinnovo(s), '2026-12-30');
});

test('piu vendite attive: conta solo l incasso della vendita giusta', () => {
  const s = stato([{ data_pagamento: '2026-10-30' }, { data_pagamento: '2026-11-30' }, { data_pagamento: '2026-12-10' }]);
  const vendita = id => ({
    id, importo_vendita: 240,
    configurazione_commerciale: { periodicita_contratto: 'mensile', data_attivazione: '2026-10-30' }
  });
  s.venditeAttivePerCliente = { c1: [vendita('v1'), vendita('v2')] };
  const date = Object.fromEntries(s.eventiAgenda().filter(e => e.tipo === 'rinnovo').map(e => [e.venditaId, e.data]));
  assert.deepEqual(date, { v1: '2027-01-30', v2: '2026-12-30' });
});

test('storico quote: cliente, persona, importo e date, dalla piu recente', () => {
  const s = appState();
  s.mappaNomiVenditori = { ale: 'Alessandro', nic: 'Nicola' };
  const pagamenti = (incassato_da, nome) => ({ incassato_da, vendite: { cliente_id: nome, clienti: { nome } } });
  s.storicoQuote = s.componiStoricoQuote([
    { id: '1', verso: 'ricevuta', quota_effettiva: 100, ricevuta_il: '2026-12-01T10:00:00Z', pagamenti: pagamenti('ale', 'Bar') },
    { id: '2', verso: 'data', profilo_id: 'nic', quota_effettiva: 40, consegnata_il: '2026-12-19T10:00:00Z', ricevuta_il: '2026-12-20T10:00:00Z', pagamenti: pagamenti('io', 'Forno') }
  ]);
  assert.deepEqual(s.storicoQuote.map(q => [q.clienteNome, q.personaNome, q.importo]), [['Forno', 'Nicola', 40], ['Bar', 'Alessandro', 100]]);
  assert.match(s.dateStoricoQuota(s.storicoQuote[0]), /Data il 19 dic 2026 · Ricevuta il 20 dic 2026/);
  s.storicoQuoteFiltro = 'ricevuta';
  assert.equal(s.storicoQuoteFiltrato().length, 1);
  assert.equal(s.totaleStoricoQuote('data'), 40);
});

test('il referente puo incassare sulle vendite degli altri, senza aprire ad altri ruoli', () => {
  const sql = fs.readFileSync('supabase/migrations/20261223220000_referente_incassa_tutte_le_vendite.sql', 'utf8');
  assert.match(sql, /pr\.id = v_user and pr\.ruolo_economico = 'referente'/);
  assert.match(sql, /from public, anon;/);
  assert.doesNotMatch(sql, /'produzione'/);
});
