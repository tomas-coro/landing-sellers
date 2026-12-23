const { test } = require('node:test');
const assert = require('node:assert');
require('../js/app.js');
const mixin = require('../js/app-economia.js');

const partecipanti = [
  { id: 'a', ruolo: 'referente' },
  { id: 't', ruolo: 'produzione' },
  { id: 'v', ruolo: 'venditore' }
];

test('quando registra Tomas il venditore di base e Alessandro, non lui', () => {
  assert.strictEqual(mixin.venditoreBaseEconomia(partecipanti, 't', true).id, 'a');
});

test('un altro venditore resta il venditore di base di se stesso', () => {
  assert.strictEqual(mixin.venditoreBaseEconomia(partecipanti, 'v', false).id, 'v');
});

test('senza utente tra i partecipanti si ricade su Alessandro', () => {
  assert.strictEqual(mixin.venditoreBaseEconomia(partecipanti, undefined, false).id, 'a');
});

async function inizializza(nomeUtente, idUtente) {
  const profili = [
    { id: 'a', ruolo_economico: 'referente', nome: 'Alessandro' },
    { id: 't', ruolo_economico: 'produzione', nome: 'Tomas' },
    { id: 'v', ruolo_economico: 'venditore', nome: 'Luca' }
  ];
  global.window = { supabaseClient: { rpc: async () => ({ data: profili, error: null }) } };
  const ctx = {
    ...mixin,
    isAdmin: false,
    sessione: { user: { id: idUtente, email: '' } },
    profilo: { nome: nomeUtente, username: '' },
    venditaEconomicaForm: { partecipanti: [], venditoriDisponibili: [], applicaBonusVenditore: true },
    utenteCorrenteETomas: () => nomeUtente === 'Tomas',
    aggiornaConfigurazioneVendita() {}
  };
  await ctx.inizializzaPartecipantiEconomia();
  return ctx.venditaEconomicaForm;
}

test('registra Tomas: venditore Alessandro e bonus +12% spento', async () => {
  const form = await inizializza('Tomas', 't');
  assert.strictEqual(form.partecipanti.find(p => p.haVenduto).id, 'a');
  assert.strictEqual(form.incassatoDa, 'a');
  assert.strictEqual(form.applicaBonusVenditore, false);
});

test('registra un altro venditore: venditore lui e bonus +12% spento di base', async () => {
  const form = await inizializza('Luca', 'v');
  assert.strictEqual(form.partecipanti.find(p => p.haVenduto).id, 'v');
  assert.strictEqual(form.applicaBonusVenditore, false);
});

test('riepilogo del cliente scelto: vendite attive e rinnovo', () => {
  const ctx = {
    ...mixin,
    clienteEconomiaSelezionato: { id: 'c1', data_rinnovo: '2027-03-14T00:00:00Z' },
    venditeAttivePerCliente: { c1: [{ id: 'v1', servizio: 'Sito vetrina', importo_vendita: '1080', data_vendita: '2026-03-14' }] }
  };
  const r = ctx.riepilogoClienteEconomia();
  assert.deepStrictEqual(r.vendite, [{ id: 'v1', titolo: 'Sito vetrina', importo: 1080, data: '2026-03-14' }]);
  assert.strictEqual(r.rinnovo, '2027-03-14');
  assert.deepStrictEqual({ ...ctx, clienteEconomiaSelezionato: null }.riepilogoClienteEconomia(), { vendite: [], rinnovo: '' });
});
