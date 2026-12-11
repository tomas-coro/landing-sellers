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

  function costoRinnovoLotto(lotto, dataRinnovo) {
    const mesi = mesiTrascorsi(lotto.data, dataRinnovo);
    return arrotonda(
      (lotto.segmenti || []).reduce(
        (totale, s) => totale + intero(s.pagine) * Number(s.prezzoMensile) * mesi,
        0
      )
    );
  }

  function costoRinnovo(lotti, dataRinnovo) {
    return arrotonda(
      (lotti || []).reduce((totale, lotto) => totale + costoRinnovoLotto(lotto, dataRinnovo), 0)
    );
  }

  function totalePagine(lotti) {
    return (lotti || []).reduce((totale, lotto) => totale + intero(lotto.pagine), 0);
  }

  /* Un lotto e' quello che si salva in configurazione_commerciale. */
  function creaLotto(esistenti, nuove, data) {
    const segmenti = segmentiPagine(esistenti, nuove);
    return {
      data,
      pagine: intero(nuove),
      segmenti,
      importoIniziale: costoCreazione(segmenti)
    };
  }

  return {
    FASCE,
    segmentiPagine,
    costoCreazione,
    mesiTrascorsi,
    costoRinnovoLotto,
    costoRinnovo,
    totalePagine,
    creaLotto
  };
});
