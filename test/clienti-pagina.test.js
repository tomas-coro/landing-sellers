const { test } = require('node:test');
const assert = require('node:assert');
const rete = require('../js/app-rete.js');
const clienti = require('../js/app-clienti.js');
const { indicizzaAlbero } = rete.__puri;
const {
  tappaCliente, giorniTra, quandoFa, frasePerScadenza, daFareCliente, rigaCliente, ordinaRighe,
  sezioniUrgenza, filtraRighe, filtriDisponibili, perimetroClienti, markupSezioni
} = clienti.__puri;

// Albero come nel database: Alessandro > Nicola, Nicholas > Selim.
const albero = indicizzaAlbero([
  { id: 'ale', nome: 'Alessandro', responsabile_id: null, livello: 1 },
  { id: 'nho', nome: 'Nicholas', responsabile_id: 'ale', livello: 2 },
  { id: 'nic', nome: 'Nicola', responsabile_id: 'ale', livello: 2 },
  { id: 'sel', nome: 'Selim', responsabile_id: 'nho', livello: 3 }
]);

test('le tappe cliente seguono il percorso commerciale completo', () => {
  assert.strictEqual(tappaCliente({ stato: 'contattato' }), 1);
  assert.strictEqual(tappaCliente({}), 1);
  assert.strictEqual(tappaCliente({ stato: 'acquisito' }), 2);
  assert.strictEqual(tappaCliente({ stato: 'brief_mandato' }), 3);
  assert.strictEqual(tappaCliente({ stato: 'vinto', stato_produzione: 'in_lavorazione' }), 4);
  assert.strictEqual(tappaCliente({ stato: 'vinto', stato_produzione: 'da_avviare' }), 4);
  assert.strictEqual(tappaCliente({ stato: 'completato', stato_produzione: 'pubblicato' }), 5);
  assert.strictEqual(tappaCliente({ stato: 'vinto', stato_produzione: 'pubblicato' }), 5);
  assert.strictEqual(tappaCliente({ stato: 'perso' }), 6);
});

test('Alessandro: parte dai diretti, "Tutta la rete" prende il suo ramo', () => {
  const own = perimetroClienti({ albero, viewerId: 'ale', modo: 'own' });
  assert.deepStrictEqual(own.ids, ['ale']);
  assert.ok(own.haSegmento);
  assert.ok(!own.haCampo);

  const rete4 = perimetroClienti({ albero, viewerId: 'ale', modo: 'rete' });
  assert.deepStrictEqual([...rete4.ids].sort(), ['ale', 'nho', 'nic', 'sel']);
  assert.ok(rete4.haCampo);

  const scelti = perimetroClienti({ albero, viewerId: 'ale', modo: 'rete', scelti: ['nic', 'sel'] });
  assert.deepStrictEqual(scelti.ids, ['nic', 'sel']);
  assert.ok(scelti.filtrato);
});

test('Nicholas vede i suoi e Selim, mai Nicola', () => {
  const r = perimetroClienti({ albero, viewerId: 'nho', modo: 'rete' });
  assert.deepStrictEqual([...r.ids].sort(), ['nho', 'sel']);
  // una scelta fuori dal suo ramo viene ignorata
  const fuori = perimetroClienti({ albero, viewerId: 'nho', modo: 'rete', scelti: ['nic'] });
  assert.deepStrictEqual([...fuori.ids].sort(), ['nho', 'sel']);
});

test('Nicola e Selim (foglie): niente segmento ne campo, solo i propri', () => {
  const r = perimetroClienti({ albero, viewerId: 'nic', modo: 'rete' });
  assert.ok(!r.haSegmento);
  assert.ok(!r.haCampo);
  assert.deepStrictEqual(r.ids, ['nic']);
  assert.deepStrictEqual(perimetroClienti({ albero, viewerId: 'sel', modo: 'rete' }).ids, ['sel']);
});

test('Tomas (non e un nodo): vede tutto, anche i clienti non assegnati, e puo filtrare', () => {
  const tutto = perimetroClienti({ albero, viewerId: 'tomas', modo: 'own' });
  assert.strictEqual(tutto.ids, null);
  assert.ok(tutto.haCampo);
  assert.ok(!tutto.haSegmento);
  const filtrato = perimetroClienti({ albero, viewerId: 'tomas', scelti: ['nic'] });
  assert.deepStrictEqual(filtrato.ids, ['nic']);
});

const scheda = (extra = {}) => ({
  nome: 'Adioro', totalePagamento: 2400, valoreAnnuale: 1200, percentualeIncassata: 49.6,
  prossimaScadenza: { tipo: 'contatto', data: '2026-10-13', label: 'Contatto' },
  prossimaScadenzaLabel: 'Contatto', prossimaScadenzaInRitardo: true, ...extra
});

const OGGI = '2026-12-01';

test('la riga usa la prossima_azione scritta, altrimenti la scadenza, e dice da quanto e scaduta', () => {
  const scritta = rigaCliente({ id: 'c1', stato: 'contattato', prossima_azione: ' Inviare il brief ', venditore_id: 'nic' }, scheda(), OGGI);
  assert.strictEqual(scritta.azione, 'Inviare il brief');
  assert.strictEqual(scritta.quando, 'Scaduta da 49 giorni');
  assert.ok(scritta.ritardo);
  assert.strictEqual(scritta.valore, 2400);

  const dalla = rigaCliente({ id: 'c2', stato: 'vinto' }, scheda({ prossimaScadenzaLabel: 'Rata 300 €', prossimaScadenzaInRitardo: false, prossimaScadenza: { tipo: 'rata', data: '2026-12-10' } }), OGGI);
  assert.strictEqual(dalla.azione, 'Rata 300 €');
  assert.strictEqual(dalla.quando, 'Il 10/12');
  assert.strictEqual(dalla.giorniAllaData, 9);
  assert.ok(!dalla.ritardo);

  const nessuna = rigaCliente({ id: 'c3', stato: 'vinto' }, scheda({ prossimaScadenza: null, prossimaScadenzaInRitardo: false, totalePagamento: 0 }), OGGI);
  assert.strictEqual(nessuna.azione, '');
  assert.strictEqual(nessuna.quando, '');
  assert.strictEqual(nessuna.valore, 1200); // senza totale contratto usa il valore annuo
});

test('le frasi di scadenza parlano di giorni, non di date da decifrare', () => {
  assert.strictEqual(frasePerScadenza('2026-11-30', OGGI), 'Scaduta ieri');
  assert.strictEqual(frasePerScadenza('2026-11-20', OGGI), 'Scaduta da 11 giorni');
  assert.strictEqual(frasePerScadenza('2026-12-01', OGGI), 'Oggi');
  assert.strictEqual(frasePerScadenza('2026-12-02', OGGI), 'Domani');
  assert.strictEqual(frasePerScadenza('2026-12-25', OGGI), 'Il 25/12');
  assert.strictEqual(frasePerScadenza('', OGGI), '');
  assert.strictEqual(giorniTra('2026-11-30', '2026-12-01'), 1);
});

test('"ultima attivita" dice oggi, ieri, giorni o mesi fa', () => {
  const adesso = new Date(2026, 11, 1, 12, 0);
  assert.strictEqual(quandoFa(new Date(2026, 11, 1, 8, 0), adesso), 'Oggi');
  assert.strictEqual(quandoFa(new Date(2026, 10, 30, 23, 0), adesso), 'Ieri');
  assert.strictEqual(quandoFa(new Date(2026, 10, 28, 9, 0), adesso), '3 giorni fa');
  assert.strictEqual(quandoFa(new Date(2026, 8, 1), adesso), '3 mesi fa');
  assert.strictEqual(quandoFa('non e una data', adesso), '');
});

test('"Da fare" della scheda usa la stessa scadenza della lista', () => {
  const rata = scheda({ prossimaScadenza: { tipo: 'rata', data: '2026-11-20' }, prossimaScadenzaLabel: 'Rata 300 €' });
  const [voce] = daFareCliente({ id: 'c1', stato: 'vinto', haVenditaAttiva: true }, rata, { oggiIso: OGGI, puoChiamare: true });
  assert.strictEqual(voce.testo, 'Rata 300 €');
  assert.strictEqual(voce.sub, 'Scaduta da 11 giorni');
  assert.ok(voce.ritardo);
  assert.strictEqual(voce.azione, 'incassa');

  const senzaVendita = daFareCliente({ id: 'c1', stato: 'vinto' }, rata, { oggiIso: OGGI, puoChiamare: true });
  assert.strictEqual(senzaVendita[0].azione, null);

  const contatto = daFareCliente({ id: 'c2', stato: 'contattato', prossima_azione: 'Mandare il preventivo' }, scheda({ prossimaScadenzaInRitardo: false, prossimaScadenza: { tipo: 'contatto', data: '2026-12-02' } }), { oggiIso: OGGI, puoRicontattare: true });
  assert.strictEqual(contatto.length, 1); // l'azione scritta e la data sono la stessa voce
  assert.strictEqual(contatto[0].testo, 'Mandare il preventivo');
  assert.strictEqual(contatto[0].sub, 'Domani');
  assert.strictEqual(contatto[0].azione, 'ricontatto');
});

test('"Da fare": azione scritta senza data, cliente senza nulla, cliente mancato', () => {
  const nessunaScadenza = scheda({ prossimaScadenza: null, prossimaScadenzaInRitardo: false });
  const senzaData = daFareCliente({ id: 'c3', stato: 'acquisito', prossima_azione: 'Preparare il brief' }, nessunaScadenza, { oggiIso: OGGI, puoChiamare: true });
  assert.deepStrictEqual(senzaData.map(v => [v.testo, v.sub, v.azione]), [['Preparare il brief', 'Senza data', 'chiama']]);
  assert.deepStrictEqual(daFareCliente({ id: 'c4', stato: 'acquisito' }, nessunaScadenza, { oggiIso: OGGI }), []);
  assert.deepStrictEqual(daFareCliente({ id: 'c5', stato: 'perso', prossima_azione: 'x' }, scheda(), { oggiIso: OGGI }), []);
});

test('i clienti mancati non risultano mai scaduti', () => {
  const r = rigaCliente({ id: 'c4', stato: 'perso' }, scheda());
  assert.strictEqual(r.tappa, 6);
  assert.ok(!r.ritardo);
});

test('dentro un gruppo i clienti piu recenti stanno in cima, chi non ha data di creazione in fondo', () => {
  const r = (nome, creatoIl) => ({ nome, creatoIl, tappa: 1, valore: 100 });
  const ordinate = ordinaRighe([r('C', ''), r('B', '2026-10-20T09:00:00Z'), r('A', '2026-12-01T09:00:00Z'), r('D', '2026-10-20T09:00:00Z')]);
  assert.deepStrictEqual(ordinate.map(x => x.nome), ['A', 'B', 'D', 'C']);
});

test('rigaCliente porta la data di creazione usata per l\'ordine', () => {
  assert.strictEqual(rigaCliente({ id: 'x', nome: 'X', creato_il: '2026-12-01T09:00:00Z' }, null).creatoIl, '2026-12-01T09:00:00Z');
});

const r = (nome, extra = {}) => ({ id: 'id-' + nome, nome, tappa: 1, valore: 0, data: '', giorniAllaData: null, ritardo: false, referente: '', azione: '', quando: '', venditoreId: 'nic', ...extra });

test('le sezioni stanno per urgenza, saltano le vuote e tengono i mancati in fondo', () => {
  const sezioni = sezioniUrgenza([
    r('Senza'),
    r('Lontano', { data: '2026-12-30', giorniAllaData: 29 }),
    r('Domani', { data: '2026-12-02', giorniAllaData: 1 }),
    r('Scaduto', { data: '2026-11-20', giorniAllaData: -11, ritardo: true }),
    r('Perso', { tappa: 6 })
  ]);
  assert.deepStrictEqual(sezioni.map(s => [s.chiave, s.righe.map(x => x.nome)]), [
    ['ritardo', ['Scaduto']],
    ['settimana', ['Domani']],
    ['dopo', ['Lontano']],
    ['nessuna', ['Senza']],
    ['mancati', ['Perso']]
  ]);
  assert.deepStrictEqual(sezioniUrgenza([r('A')]).map(s => s.chiave), ['nessuna']);
  assert.deepStrictEqual(sezioniUrgenza([]), []);
});

test('un cliente con scadenza oltre 7 giorni non sparisce: va in "Piu avanti"', () => {
  const sette = sezioniUrgenza([r('Sette', { data: '2026-12-08', giorniAllaData: 7 }), r('Otto', { data: '2026-12-09', giorniAllaData: 8 })]);
  assert.deepStrictEqual(sette.map(s => [s.chiave, s.righe[0].nome]), [['settimana', 'Sette'], ['dopo', 'Otto']]);
});

test('le pillole contano i clienti, nascondono quelle a zero e filtrano insieme alla ricerca', () => {
  const righe = [
    r('Alfa', { tappa: 1, ritardo: true }), r('Beta', { tappa: 1 }), r('Gamma', { tappa: 3, referente: 'Mario Rossi' }),
    r('Delta', { tappa: 4 }), r('Eco', { tappa: 6 })
  ];
  const pillole = filtriDisponibili(righe);
  assert.deepStrictEqual(pillole.map(p => [p.chiave, p.n]), [['tutti', 4], ['ritardo', 1], [1, 2], [3, 1], [4, 1]]);
  assert.ok(pillole.find(p => p.chiave === 'ritardo').urgente);
  assert.ok(!pillole.some(p => p.chiave === 2 || p.chiave === 5)); // tappe vuote

  assert.deepStrictEqual(filtraRighe(righe, 'tutti').length, 4);
  assert.ok(!filtraRighe(righe, 'tutti', 'eco').length);
  assert.deepStrictEqual(filtraRighe(righe, 'ritardo').map(x => x.nome), ['Alfa']);
  assert.deepStrictEqual(filtraRighe(righe, 1).map(x => x.nome), ['Alfa', 'Beta']);
  assert.deepStrictEqual(filtraRighe(righe, 1, ' BET ').map(x => x.nome), ['Beta']);
  assert.deepStrictEqual(filtraRighe(righe, 'tutti', 'rossi').map(x => x.nome), ['Gamma']);
  assert.deepStrictEqual(filtraRighe(righe, 'mancati').map(x => x.nome), ['Eco']);
  assert.deepStrictEqual(filtraRighe(righe, 3, 'alfa'), []);
});

test('il markup limita a 5 per sezione, offre "Mostra altri", protegge l html e non scrive trattini vuoti', () => {
  const righe = ['<b>x</b>', 'B', 'C', 'D', 'E', 'F', 'G'].map((nome, i) => r(nome, { tappa: 2, valore: i === 1 ? 600 : 0, azione: 'Inviare il brief', quando: 'Scaduta ieri', ritardo: true }));
  const sezioni = sezioniUrgenza(righe);
  const base = { sezioni, altri: {}, mostraTutte: false, mostraVenditore: false, nomeVenditore: () => 'Nicola' };

  const chiuso = markupSezioni(base);
  assert.strictEqual((chiuso.match(/data-cliente=/g) || []).length, 5);
  assert.match(chiuso, /Mostra altri 2/);
  assert.doesNotMatch(chiuso, /<b>x<\/b>/);
  assert.match(chiuso, /cli-it lt/);
  assert.match(chiuso, /cli-sec-h late/);
  assert.match(chiuso, /Inviare il brief · Scaduta ieri/);
  assert.strictEqual((chiuso.match(/class="cli-val"/g) || []).length, 1); // importo solo dove c'e
  assert.doesNotMatch(chiuso, />-</);

  assert.strictEqual((markupSezioni({ ...base, altri: { ritardo: true } }).match(/data-cliente=/g) || []).length, 7);
  assert.doesNotMatch(markupSezioni({ ...base, mostraTutte: true }), /Mostra altri/);
  assert.match(markupSezioni({ ...base, mostraVenditore: true }), /cli-sel">Nicola/);
});

test('i trattini di avanzamento riempiono le tappe fatte e segnano quella attuale', () => {
  const html = markupSezioni({ sezioni: sezioniUrgenza([r('A', { tappa: 3 })]), altri: {}, mostraTutte: false, mostraVenditore: false, nomeVenditore: () => '' });
  assert.match(html, /<i class="f"><\/i><i class="f"><\/i><i class="c"><\/i><i><\/i><i><\/i>/);
  const mancato = markupSezioni({ sezioni: sezioniUrgenza([r('B', { tappa: 6 })]), altri: {}, mostraTutte: false, mostraVenditore: false, nomeVenditore: () => '' });
  assert.doesNotMatch(mancato, /cli-dots/);
});

test('il popup venditori filtra per nome e applica le stesse scorciatoie della rete', () => {
  const stato = Object.assign({}, clienti, {
    clientiNodi: Object.values(albero.perId).map(n => ({ ...n, responsabile_id: n.padre })),
    clientiModo: 'rete',
    clientiScelti: [],
    clientiRicerca: 'sel',
    clientiFoglioTmp: [],
    sessione: { user: { id: 'ale' } }
  });

  assert.deepStrictEqual(stato.clientiElencoFoglio().map(n => n.id), ['sel']);
  stato.clientiScorciatoia('io');
  assert.deepStrictEqual(stato.clientiFoglioTmp, ['ale']);
  stato.clientiScorciatoia('team');
  assert.deepStrictEqual([...stato.clientiFoglioTmp].sort(), ['ale', 'nho', 'nic', 'sel']);
});

test('un cliente mancato mostra il motivo e nessuna scadenza', () => {
  const scheda = { prossimaScadenza: { data: '2026-11-01', tipo: 'contatto' }, prossimaScadenzaLabel: 'Contatto', prossimaScadenzaInRitardo: true };
  const riga = rigaCliente({ id: 'x', nome: 'Rosa', stato: 'perso', esito_motivazione: 'Ha scelto un altro fornitore' }, scheda, '2026-12-17');
  assert.equal(riga.azione, 'Ha scelto un altro fornitore');
  assert.equal(riga.quando, '');
  assert.equal(riga.data, '');
  assert.equal(riga.ritardo, false);
});

test('filtro Da iniziare: solo convertiti (tappa 4) con produzione non avviata', () => {
  const righe = [
    r('Fermo', { tappa: 4, produzione: '' }),
    r('Corso', { tappa: 4, produzione: 'in_lavorazione' }),
    r('Online', { tappa: 5, produzione: 'pubblicato' }),
    r('Brief', { tappa: 3 })
  ];
  assert.deepStrictEqual(filtraRighe(righe, 'da_iniziare').map(x => x.nome), ['Fermo']);
});
