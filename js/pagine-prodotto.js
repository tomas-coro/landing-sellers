(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PagineProdotto = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FASCE = [
    { da: 1, a: 25, prezzoMensile: 1 },
    { da: 26, a: 50, prezzoMensile: 0.75 },
    { da: 51, a: Infinity, prezzoMensile: 0.5 }
  ];

  const MESI_ANNO = 12;

  function intero(valore) {
    const n = Math.floor(Number(valore));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function arrotonda(valore) {
    return Math.round((Number(valore) + Number.EPSILON) * 100) / 100;
  }

  /* Le nuove pagine riempiono le fasce a partire da quelle gia' occupate
     dal totale del cliente. Il prezzo di ogni pagina resta quello della
     fascia in cui e' caduta alla creazione. */
  function segmentiPagine(esistenti, nuove) {
    const segmenti = [];
    let restanti = intero(nuove);
    let posizione = intero(esistenti);

    FASCE.forEach(fascia => {
      if (restanti <= 0) return;
      const libere = Math.max(0, fascia.a - Math.max(posizione, fascia.da - 1));
      const quante = Math.min(libere, restanti);
      if (quante > 0) {
        segmenti.push({ pagine: quante, prezzoMensile: fascia.prezzoMensile });
        restanti -= quante;
        posizione += quante;
      }
    });

    return segmenti;
  }

  function costoCreazione(segmenti) {
    return arrotonda(
      (segmenti || []).reduce(
        (totale, s) => totale + intero(s.pagine) * Number(s.prezzoMensile) * MESI_ANNO,
        0
      )
    );
  }

  function dataParti(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    return { anno: Number(m[1]), mese: Number(m[2]), giorno: Number(m[3]) };
  }

  /* Mesi INTERI dalla creazione al rinnovo: il giorno parziale non conta.
     E' l'unico punto da cambiare se la regola di arrotondamento cambia. */
  function mesiTrascorsi(dataCreazione, dataRinnovo) {
    const da = dataParti(dataCreazione);
    const a = dataParti(dataRinnovo);
    if (!da || !a) return 0;

    let mesi = (a.anno - da.anno) * 12 + (a.mese - da.mese);
    if (a.giorno < da.giorno) mesi -= 1;

    return Math.max(0, Math.min(MESI_ANNO, mesi));
  }

  /* Lo sconto "anche sui rinnovi" e legato al contratto base: vale fino alla
     sua scadenza di oggi (letta con scadenzaBase(id): data, '' se il contratto
     non ha scadenza, undefined se non si trova). Se il contratto non si trova
     vale la data salvata nel lotto. E sempre una percentuale: il rinnovo e
     proporzionale ai mesi. */
  function scontoRinnovoAttivo(lotto, dataRinnovo, scadenzaBase) {
    const sconto = lotto.scontoRinnovi;
    if (!sconto || !(Number(sconto.percentuale) > 0)) return 0;

    let fine = sconto.fino_al ? String(sconto.fino_al).slice(0, 10) : '';
    let seguiContratto = false;

    if (sconto.vendita_base_id && typeof scadenzaBase === 'function') {
      const scadenza = scadenzaBase(sconto.vendita_base_id);
      if (scadenza !== undefined) {
        fine = scadenza ? String(scadenza).slice(0, 10) : '';
        seguiContratto = true;
      }
    }

    if (!fine) return seguiContratto ? Number(sconto.percentuale) : 0;
    return String(dataRinnovo || '').slice(0, 10) <= fine ? Number(sconto.percentuale) : 0;
  }

  function costoRinnovoLotto(lotto, dataRinnovo, scadenzaBase) {
    const mesi = mesiTrascorsi(lotto.data, dataRinnovo);
    const listino = (lotto.segmenti || []).reduce(
      (totale, s) => totale + intero(s.pagine) * Number(s.prezzoMensile) * mesi,
      0
    );
    return arrotonda(
      listino * (1 - scontoRinnovoAttivo(lotto, dataRinnovo, scadenzaBase) / 100)
    );
  }

  function costoRinnovo(lotti, dataRinnovo, scadenzaBase) {
    return arrotonda(
      (lotti || []).reduce(
        (totale, lotto) => totale + costoRinnovoLotto(lotto, dataRinnovo, scadenzaBase),
        0
      )
    );
  }

  /* Le pagine che il cliente aveva gia' prima di un lotto (non registrate
     dall'app) restano contate: il totale e' il piu' alto tra la somma dei
     lotti e il punto raggiunto da ogni lotto (esistenti + pagine). */
  function totalePagine(lotti) {
    const somma = (lotti || []).reduce((totale, lotto) => totale + intero(lotto.pagine), 0);
    const raggiunto = (lotti || []).reduce(
      (massimo, lotto) => Math.max(massimo, intero(lotto.esistenti) + intero(lotto.pagine)),
      0
    );
    return Math.max(somma, raggiunto);
  }

  /* Righe leggibili per le nuove pagine: da quale numero a quale, a che
     prezzo al mese e quanto fanno per 12 mesi. */
  function dettaglioScaglioni(esistenti, nuove) {
    let da = intero(esistenti) + 1;
    return segmentiPagine(esistenti, nuove).map(s => {
      const riga = {
        da,
        a: da + s.pagine - 1,
        pagine: s.pagine,
        prezzoMensile: s.prezzoMensile,
        importo: arrotonda(s.pagine * s.prezzoMensile * MESI_ANNO)
      };
      da += s.pagine;
      return riga;
    });
  }

  /* Sconto sul totale delle pagine. tipo: 'percentuale', 'fisso' (euro) o
     'prezzo_fisso' (prezzo finale voluto). Valori non validi = nessuno sconto. */
  function scontoPagine(listino, sconto) {
    const lordo = Math.max(0, Number(listino) || 0);
    const valore = Number(sconto && sconto.valore);
    if (!sconto || !(valore > 0) || !(lordo > 0)) return 0;

    if (sconto.tipo === 'percentuale') {
      return valore > 100 ? 0 : arrotonda(lordo * valore / 100);
    }
    if (sconto.tipo === 'fisso') {
      return arrotonda(Math.min(lordo, valore));
    }
    if (sconto.tipo === 'prezzo_fisso') {
      return arrotonda(Math.max(0, lordo - Math.min(lordo, valore)));
    }
    return 0;
  }

  function prezzoPagineScontato(listino, sconto) {
    return arrotonda((Number(listino) || 0) - scontoPagine(listino, sconto));
  }

  /* Un lotto e' quello che si salva in configurazione_commerciale. Con uno
     sconto "anche sui rinnovi" ricorda la percentuale e fino a quando vale. */
  function creaLotto(esistenti, nuove, data, sconto) {
    const segmenti = segmentiPagine(esistenti, nuove);
    const importoIniziale = costoCreazione(segmenti);
    const lotto = {
      data,
      pagine: intero(nuove),
      esistenti: intero(esistenti),
      segmenti,
      importoIniziale
    };

    const euroSconto = scontoPagine(importoIniziale, sconto);
    if (sconto && sconto.rinnovi && (sconto.fino_al || sconto.vendita_base_id) && euroSconto > 0) {
      lotto.scontoRinnovi = {
        percentuale: arrotonda(euroSconto / importoIniziale * 100)
      };
      if (sconto.fino_al) lotto.scontoRinnovi.fino_al = String(sconto.fino_al).slice(0, 10);
      if (sconto.vendita_base_id) lotto.scontoRinnovi.vendita_base_id = String(sconto.vendita_base_id);
    }
    return lotto;
  }

  return {
    FASCE,
    segmentiPagine,
    costoCreazione,
    mesiTrascorsi,
    costoRinnovoLotto,
    costoRinnovo,
    totalePagine,
    dettaglioScaglioni,
    scontoPagine,
    prezzoPagineScontato,
    creaLotto
  };
});
