(function (root, factory) {
  const api = factory(root);

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appPdfRiepilogoMixin = api.mixin;
    root.pdfRiepilogoApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const PagineProdotto = typeof require === 'function'
    ? require('./pagine-prodotto.js')
    : root.PagineProdotto;

  const LIME = [200, 255, 61];
  const NERO = [17, 17, 17];
  const CARTA = [244, 241, 234];
  const CARD = [251, 250, 246];
  const BORDO = [196, 191, 180];
  const RIGA = [222, 217, 206];
  const GRIGIO = [84, 84, 76];
  const GRIGIO_CHIARO = [214, 214, 205];
  const VERDE = [30, 125, 50];

  const IVA_ALIQUOTA = 22;

  const FORNITORE = {
    nome: 'A.L. Consultant di Alessandro Longo',
    indirizzo: 'Vicolo Brovedan 9, 33100 Udine (UD)',
    piva: 'P.IVA 02929510309',
    email: 'info@landingevolution.it',
    termini: 'landingevolution.it/termini.html'
  };

  const COMPRESO = [
    'Sito personalizzato single page, con adattamento grafico a logo, colori e identità del cliente',
    'Inserimento di testi, foto e materiali forniti dal cliente',
    'Configurazione tecnica iniziale e pubblicazione online',
    'Hosting incluso nel canone',
    'Manutenzione tecnica ordinaria e aggiornamenti di sicurezza dell\'infrastruttura',
    'Collegamento di un dominio già posseduto dal cliente',
    'Fino a 3 cicli di revisione iniziali',
    'Una richiesta di modifica al mese (circa 60 minuti di lavoro), presa in carico entro 2 giorni lavorativi',
    'Assistenza tecnica sui malfunzionamenti, senza consumare la modifica mensile',
    'Dominio e caselle email solo se indicati nel riepilogo'
  ];

  const NON_COMPRESO = [
    'Logo, brand identity, shooting foto o video e copywriting esteso (quotabili a parte)',
    'Traduzioni oltre le lingue scelte, e-commerce, aree riservate, gestionali e integrazioni personalizzate',
    'SEO avanzata, campagne pubblicitarie, consulenza legale o fiscale e redazione professionale di privacy e cookie policy'
  ];

  function condizioniContratto(durata) {
    return [
      'Prezzi IVA esclusa: l\'IVA del ' + IVA_ALIQUOTA + '% è indicata a parte nel totale',
      `Durata ${durata} dall'attivazione, poi rinnovo automatico di 12 mesi salvo disdetta via email a ${FORNITORE.email} almeno 30 giorni prima della scadenza`,
      'Il pagamento mensile è una rata del corrispettivo annuale: il contratto non è disdettabile mese per mese',
      'Sito normalmente pronto entro 7 giorni lavorativi dalla ricezione di pagamento o conferma d\'ordine e di tutti i materiali',
      'Dopo 7 giorni dalla scadenza di un pagamento il servizio può essere sospeso',
      'I contenuti restano del cliente; codice e struttura tecnica restano del fornitore, con diritto d\'uso per la durata del contratto',
      'Servizio per professionisti e imprese. Legge italiana, foro di Udine'
    ];
  }

  const SCRIPT_PDF = [
    'js/vendor/jspdf-4.2.1.umd.min.js',
    'js/vendor/montserrat-pdf.js'
  ];

  let ultimoPdf = null;
  let caricamentoLibreria = null;

  function euro(valore) {
    const numero = Math.round((Number(valore) || 0) * 100) / 100;
    const [intero, decimali] = Math.abs(numero).toFixed(2).split('.');
    const migliaia = intero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (numero < 0 ? '-' : '') + migliaia + ',' + decimali + ' €';
  }

  function numeroIt(valore) {
    return String(Number(valore) || 0).replace('.', ',');
  }

  function dataIt(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  }

  function slug(testo) {
    const pulito = String(testo || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return pulito || 'cliente';
  }

  function nomeFilePdf(nomeCliente) {
    return `riepilogo-${slug(nomeCliente)}.pdf`;
  }

  function scontoRicorrente(lordo, cfg) {
    const valore = Math.max(0, Number(cfg.sconto_valore) || 0);
    if (!cfg.sconto_tipo || valore <= 0) return lordo;
    if (cfg.sconto_tipo === 'prezzo_fisso') return valore;
    if (cfg.sconto_tipo === 'percentuale') {
      return valore > 100 ? lordo : lordo * (1 - valore / 100);
    }
    if (cfg.sconto_tipo === 'fisso') return Math.max(0, lordo - valore);
    return lordo;
  }

  function campiMancanti({ cliente, configurazione, catalogo }) {
    const mancanti = [];
    if (!String(cliente?.nome || '').trim()) mancanti.push('Nome del cliente');
    if (!String(cliente?.referente || '').trim()) {
      mancanti.push('Referente del cliente');
    }
    const cfg = configurazione;
    const formulaOk =
      cfg && typeof cfg === 'object' && catalogo?.formule?.[cfg.formula];
    if (!formulaOk) {
      mancanti.push('Scelte della vendita (modifica la vendita e salvala di nuovo)');
    }
    return mancanti;
  }

  function costruisciRiepilogo({ cliente, configurazione, catalogo, dataVendita }) {
    const mancanti = campiMancanti({ cliente, configurazione, catalogo });
    if (mancanti.length) return { mancanti };

    const cfg = configurazione;
    const formula = catalogo.formule[cfg.formula];
    const annuale = formula.id === 'annuale';
    const perPeriodo = annuale ? 12 : 1;
    const durata = Math.max(1, Math.min(4, Number(cfg.durata_contratto_anni) || 1));

    const scelte = [];
    const prezzoMese = (prezzo) => `${numeroIt(prezzo)} €/mese`;

    scelte.push({
      nome: formula.nome,
      nota: annuale ? 'Setup incluso' : 'Canone mensile',
      importo: Number(formula.prezzoBase) || 0,
      ricorrente: true
    });

    (catalogo.upgrade || [])
      .filter(u => (cfg.upgrade || []).includes(u.id))
      .forEach(u => {
        scelte.push({
          nome: u.nome,
          nota: prezzoMese(u.prezzoMensile),
          importo: (Number(u.prezzoMensile) || 0) * perPeriodo,
          ricorrente: true
        });
      });

    const pagine = Number(cfg.pagine_extra) || 0;
    if (pagine > 0) {
      const prezzo = Number(catalogo.paginaExtra.prezzoMensile) || 0;
      scelte.push({
        nome: pagine === 1 ? 'Pagina extra' : `Pagine extra x${pagine}`,
        nota: pagine === 1 ? prezzoMese(prezzo) : `${prezzoMese(prezzo)} cad.`,
        importo: pagine * prezzo * perPeriodo,
        ricorrente: true
      });
    }

    const lingue = Number(cfg.lingue_extra) || 0;
    if (lingue > 0) {
      const prezzo = Number(catalogo.multilingua.prezzoMensilePerLingua) || 0;
      scelte.push({
        nome: lingue === 1 ? 'Lingua extra' : `Lingue extra x${lingue}`,
        nota: lingue === 1 ? prezzoMese(prezzo) : `${prezzoMese(prezzo)} cad.`,
        importo: lingue * prezzo * perPeriodo,
        ricorrente: true
      });
    }

    const lordo = scelte.reduce((somma, r) => somma + r.importo, 0);
    const scontato = scontoRicorrente(lordo, cfg);
    const haSconto = scontato < lordo;

    let anniScontati = 0;
    if (haSconto) {
      anniScontati = cfg.sconto_durata_anni == null
        ? durata
        : Math.max(1, Math.min(durata, Number(cfg.sconto_durata_anni) || 1));
    }

    const periodiPerAnno = annuale ? 1 : 12;
    const canoneTotale =
      scontato * periodiPerAnno * anniScontati +
      lordo * periodiPerAnno * (durata - anniScontati);

    const setup = Number(formula.setup) || 0;
    if (setup > 0) {
      scelte.push({
        nome: 'Realizzazione sito',
        nota: 'Una tantum',
        importo: setup,
        ricorrente: false
      });
    }

    if (cfg.pacchetto_sicurezza) {
      scelte.push({
        nome: 'Pacchetto sicurezza',
        nota: `${catalogo.sicurezza.nome} · una tantum`,
        importo: Number(catalogo.sicurezza.prezzo) || 0,
        ricorrente: false
      });
    }

    const pagineProdotto = Number(cfg.pagine_prodotto) || 0;
    if (pagineProdotto > 0) {
      const segmenti = PagineProdotto.segmentiPagine(0, pagineProdotto);
      scelte.push({
        nome: pagineProdotto === 1 ? 'Pagina prodotto' : `Pagine prodotto x${pagineProdotto}`,
        nota: segmenti
          .map(s => `${s.pagine} a ${prezzoMese(s.prezzoMensile)}`)
          .join(' + ') + ' · 12 mesi subito',
        importo: PagineProdotto.costoCreazione(segmenti),
        ricorrente: false
      });
    }

    if (cfg.cliente_ha_dominio === false) {
      const a = catalogo.annuali;
      [
        ['Dominio .it', cfg.dominio_it, a.dominioIt],
        ['Dominio .com', cfg.dominio_com, a.dominioCom],
        ['Email 5 caselle', cfg.email_5_caselle, a.email5]
      ].forEach(([nome, quantita, voce]) => {
        const q = Number(quantita) || 0;
        if (q <= 0) return;
        scelte.push({
          nome: q > 1 ? `${nome} x${q}` : nome,
          nota: 'Primo anno',
          importo: q * (Number(voce.prezzo) || 0),
          ricorrente: false
        });
      });
    }

    const extra = scelte
      .filter(r => !r.ricorrente)
      .reduce((somma, r) => somma + r.importo, 0);

    const unita = annuale ? 'annuo' : 'mensile';
    const canone = [{ nome: `Canone ${unita} lordo`, importo: lordo }];

    if (haSconto) {
      const percentuale = cfg.sconto_tipo === 'percentuale';
      canone.push({
        nome: 'Sconto',
        etichetta: percentuale ? `-${numeroIt(cfg.sconto_valore)}%` : '',
        nota: anniScontati === 1
          ? 'Sul primo anno'
          : `Per ${anniScontati} ${anniScontati === 1 ? 'anno' : 'anni'} di contratto`,
        importo: scontato - lordo,
        sconto: true
      });

      const unitaScontate = periodiPerAnno * anniScontati;
      const unitaPiene = periodiPerAnno * (durata - anniScontati);
      const mesiOAnni = annuale ? 'anni' : 'mesi';
      let nota = `${euro(scontato)} x ${unitaScontate} ${unitaScontate === 1 ? (annuale ? 'anno' : 'mese') : mesiOAnni}`;
      if (unitaPiene > 0) {
        nota += ` + ${euro(lordo)} x ${unitaPiene} ${unitaPiene === 1 ? (annuale ? 'anno' : 'mese') : mesiOAnni}`;
      }
      canone.push({
        nome: `Canone ${unita} scontato`,
        nota,
        importo: canoneTotale,
        forte: true
      });
    } else {
      const unitaTotali = periodiPerAnno * durata;
      const mesiOAnni = annuale ? 'anni' : 'mesi';
      canone.push({
        nome: `Canone per ${durata} ${durata === 1 ? 'anno' : 'anni'}`,
        nota: `${euro(lordo)} x ${unitaTotali} ${unitaTotali === 1 ? (annuale ? 'anno' : 'mese') : mesiOAnni}`,
        importo: canoneTotale,
        forte: true
      });
    }

    const partiTotale = ['canone'];
    if (setup > 0) partiTotale.push('realizzazione');
    if (cfg.pacchetto_sicurezza) partiTotale.push('sicurezza');
    if (scelte.some(r => /^Dominio/.test(r.nome))) partiTotale.push('dominio');
    if (scelte.some(r => /^Email/.test(r.nome))) partiTotale.push('email');

    const totale = canoneTotale + extra;
    const iva = Math.round(totale * IVA_ALIQUOTA) / 100;

    return {
      mancanti: [],
      cliente: String(cliente.nome).trim(),
      referente: String(cliente.referente).trim(),
      durata: `${durata} ${durata === 1 ? 'anno' : 'anni'}`,
      data: dataIt(dataVendita),
      titolo: `Il tuo sito ${formula.nome}`,
      scelte,
      canone,
      totale,
      imponibile: totale,
      aliquotaIva: IVA_ALIQUOTA,
      iva,
      totaleIvato: Math.round((totale + iva) * 100) / 100,
      condizioni: condizioniContratto(`${durata} ${durata === 1 ? 'anno' : 'anni'}`),
      dettaglioTotale: partiTotale.length > 1
        ? partiTotale.slice(0, -1).join(', ') + ' e ' + partiTotale[partiTotale.length - 1]
        : 'canone',
      nomeFile: nomeFilePdf(cliente.nome)
    };
  }

  function preparaFont(doc, font) {
    doc.addFileToVFS('Montserrat-Medium.ttf', font.medium);
    doc.addFont('Montserrat-Medium.ttf', 'Montserrat', 'normal');
    doc.addFileToVFS('Montserrat-Bold.ttf', font.bold);
    doc.addFont('Montserrat-Bold.ttf', 'Montserrat', 'bold');
    doc.addFileToVFS('Montserrat-ExtraBold.ttf', font.extrabold);
    doc.addFont('Montserrat-ExtraBold.ttf', 'MontserratXB', 'normal');
  }

  function disegnaPdf(JsPdf, riepilogo, font) {
    const doc = new JsPdf({ unit: 'mm', format: 'a4', compress: true });
    preparaFont(doc, font);

    const W = 210;
    const H = 297;
    const M = 16;
    const larghezza = W - M * 2;
    const PT = 0.3528;

    const testo = (stile, dimensione, rgb) => {
      if (stile === 'xb') doc.setFont('MontserratXB', 'normal');
      else doc.setFont('Montserrat', stile === 'b' ? 'bold' : 'normal');
      doc.setFontSize(dimensione);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    };

    const spaziato = (valore, x, y, opzioni, spazio) => {
      doc.setCharSpace(spazio);
      doc.text(valore, x, y, opzioni);
      doc.setCharSpace(0);
    };

    doc.setProperties({
      title: `Riepilogo ordine - ${riepilogo.cliente}`,
      author: 'Landing Evolution',
      subject: 'Riepilogo delle scelte, dei costi e delle condizioni'
    });

    const sfondo = () => {
      doc.setFillColor(...CARD);
      doc.rect(0, 0, W, H, 'F');
    };

    const piePagina = () => {
      testo('normal', 8, GRIGIO);
      doc.text(
        `Riepilogo delle scelte e dei costi. Non è una fattura. Termini completi su ${FORNITORE.termini}`,
        W / 2,
        H - 12,
        { align: 'center' }
      );
    };

    const intestazione = (y) => {
      doc.setFillColor(...NERO);
      doc.roundedRect(M, y - 6, 9, 9, 2.2, 2.2, 'F');
      doc.setFillColor(...LIME);
      doc.circle(M + 4.5, y - 1.5, 2.1, 'F');
      testo('xb', 12, NERO);
      doc.text('Landing Evolution', M + 12.5, y);
      testo('b', 9, GRIGIO);
      doc.text(riepilogo.data, W - M, y, { align: 'right' });
    };

    sfondo();
    let y = 18;
    intestazione(y);

    y += 15;
    testo('b', 7.5, GRIGIO);
    spaziato('RIEPILOGO ORDINE', M, y, undefined, 0.9);
    y += 9;
    testo('xb', 23, NERO);
    doc.text(riepilogo.titolo, M, y);

    y += 9;
    const altezzaChi = 19;
    doc.setFillColor(...CARTA);
    doc.setDrawColor(...BORDO);
    doc.setLineWidth(0.25);
    doc.roundedRect(M, y, larghezza, altezzaChi, 3.5, 3.5, 'FD');
    const colonna = larghezza / 3;
    [
      ['Cliente', riepilogo.cliente],
      ['Referente', riepilogo.referente],
      ['Durata', riepilogo.durata]
    ].forEach(([etichetta, valore], i) => {
      const x = M + 5 + colonna * i;
      testo('b', 6.5, GRIGIO);
      spaziato(etichetta.toUpperCase(), x, y + 7, undefined, 0.5);
      testo('b', 10, NERO);
      doc.text(doc.splitTextToSize(valore, colonna - 7)[0], x, y + 13.5);
    });
    y += altezzaChi + 8;

    const altezzaTotale = 36;
    const yTotale = H - 16 - 8 - altezzaTotale;
    const righe = riepilogo.scelte.length + riepilogo.canone.length;
    const spazioTitoli = 2 * 8 + 2 * 3;
    const spazioRighe = yTotale - 3 - y - spazioTitoli;
    const hRiga = Math.max(7.6, Math.min(14.5, spazioRighe / righe));

    const titoloSezione = (etichetta) => {
      testo('xb', 7.5, NERO);
      spaziato(etichetta.toUpperCase(), M, y, undefined, 0.9);
      y += 3;
    };

    const disegnaBlocco = (voci) => {
      const alto = voci.length * hRiga;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDO);
      doc.setLineWidth(0.25);
      doc.roundedRect(M, y, larghezza, alto, 3.5, 3.5, 'FD');

      const scala = Math.max(0.78, Math.min(1, hRiga / 11.5));
      const ptNome = 10.5 * scala;
      const ptNota = 8 * scala;
      const altNome = ptNome * PT * 0.72;
      const altNota = ptNota * PT * 0.72;
      const stacco = 1.7;

      voci.forEach((voce, i) => {
        const yr = y + i * hRiga;
        const forte = !!voce.forte;
        let baseNome;
        let baseNota = 0;

        if (voce.nota) {
          const blocco = altNome + stacco + altNota;
          baseNome = yr + (hRiga - blocco) / 2 + altNome;
          baseNota = baseNome + stacco + altNota;
        } else {
          baseNome = yr + hRiga / 2 + altNome / 2;
        }

        testo(forte ? 'xb' : 'b', ptNome, NERO);
        doc.text(voce.nome, M + 5, baseNome);

        if (voce.etichetta) {
          const xNome = M + 5 + doc.getTextWidth(voce.nome) + 2.4;
          testo('xb', 7.5 * scala, NERO);
          const largEtichetta = doc.getTextWidth(voce.etichetta) + 4;
          doc.setFillColor(...LIME);
          doc.roundedRect(xNome, baseNome - altNome - 1.1, largEtichetta, altNome + 2.2, 2.2, 2.2, 'F');
          doc.text(voce.etichetta, xNome + 2, baseNome - 0.05);
        }

        if (voce.nota) {
          testo('normal', ptNota, GRIGIO);
          doc.text(voce.nota, M + 5, baseNota);
        }

        testo(forte ? 'xb' : 'b', ptNome, voce.sconto ? VERDE : NERO);
        doc.text(euro(voce.importo), W - M - 5, baseNome, { align: 'right' });

        if (i < voci.length - 1) {
          doc.setDrawColor(...RIGA);
          doc.setLineWidth(0.2);
          doc.line(M + 5, yr + hRiga, W - M - 5, yr + hRiga);
        }
      });

      y += alto + 8;
    };

    const disegnaTotale = (yTot) => {
      doc.setFillColor(...NERO);
      doc.roundedRect(M, yTot, larghezza, altezzaTotale, 4.5, 4.5, 'F');

      testo('xb', 7.5, LIME);
      spaziato('TOTALE CONTRATTO', M + 8, yTot + 10, undefined, 0.9);
      testo('normal', 8, GRIGIO_CHIARO);
      const dettaglio = doc.splitTextToSize(riepilogo.dettaglioTotale, 84).slice(0, 2);
      doc.text(dettaglio, M + 8, yTot + 15.5);

      const yRighe = yTot + (dettaglio.length > 1 ? 26.5 : 22.5);
      testo('normal', 8.5, GRIGIO_CHIARO);
      doc.text('Imponibile', M + 8, yRighe);
      doc.text(euro(riepilogo.imponibile), M + 8 + 70, yRighe, { align: 'right' });
      doc.text(`IVA ${riepilogo.aliquotaIva}%`, M + 8, yRighe + 5);
      doc.text(euro(riepilogo.iva), M + 8 + 70, yRighe + 5, { align: 'right' });

      testo('xb', 7.5, LIME);
      doc.text('TOTALE IVA INCLUSA', W - M - 8, yTot + 10, { align: 'right' });
      testo('xb', 26, LIME);
      doc.text(euro(riepilogo.totaleIvato), W - M - 8, yTot + 24, { align: 'right' });
    };

    titoloSezione('Cosa hai scelto');
    disegnaBlocco(riepilogo.scelte);
    titoloSezione('Il canone');
    disegnaBlocco(riepilogo.canone);
    disegnaTotale(yTotale);
    piePagina();

    const PT_TESTO = 8.5;
    const INTERLINEA = 4;
    const STACCO_VOCI = 1.6;
    const LIMITE_PAGINA = H - 22;

    const nuovaPagina = () => {
      doc.addPage();
      sfondo();
      y = 18;
      intestazione(y);
      y += 14;
    };

    const assicuraSpazio = (alto) => {
      if (y + alto <= LIMITE_PAGINA) return;
      piePagina();
      nuovaPagina();
    };

    const misuraVoci = (voci) => voci.map(v => {
      testo('normal', PT_TESTO, NERO);
      return doc.splitTextToSize(v, larghezza - 16);
    });

    const elenco = (titolo, voci, puntini) => {
      const righeVoci = misuraVoci(voci);
      const alto = righeVoci.reduce(
        (somma, r) => somma + r.length * INTERLINEA + STACCO_VOCI,
        0
      ) + 5 - STACCO_VOCI + 3;
      assicuraSpazio(alto + 8);
      titoloSezione(titolo);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDO);
      doc.setLineWidth(0.25);
      doc.roundedRect(M, y, larghezza, alto, 3.5, 3.5, 'FD');
      let yv = y + 6.2;
      righeVoci.forEach(r => {
        if (puntini) {
          doc.setFillColor(...NERO);
          doc.circle(M + 6, yv - 1, 0.6, 'F');
        }
        testo('normal', PT_TESTO, NERO);
        doc.text(r, M + (puntini ? 10 : 6), yv, { lineHeightFactor: INTERLINEA / (PT_TESTO * PT) });
        yv += r.length * INTERLINEA + STACCO_VOCI;
      });
      y += alto + 8;
    };

    nuovaPagina();
    testo('b', 7.5, GRIGIO);
    spaziato('CONDIZIONI DEL SERVIZIO', M, y, undefined, 0.9);
    y += 9;
    testo('xb', 19, NERO);
    doc.text('Cosa è compreso e come funziona', M, y);
    y += 8;

    const f = FORNITORE;
    doc.setFillColor(...CARTA);
    doc.setDrawColor(...BORDO);
    doc.setLineWidth(0.25);
    doc.roundedRect(M, y, larghezza, 19, 3.5, 3.5, 'FD');
    testo('b', 6.5, GRIGIO);
    spaziato('FORNITORE', M + 5, y + 7, undefined, 0.5);
    testo('xb', 10, NERO);
    doc.text(f.nome, M + 5, y + 12.5);
    testo('normal', 8, GRIGIO);
    doc.text(`${f.indirizzo} · ${f.piva} · ${f.email}`, M + 5, y + 16.5);
    y += 19 + 8;

    elenco('Cosa è compreso nel sito', COMPRESO, true);
    elenco('Cosa non è compreso', NON_COMPRESO, true);
    elenco('Condizioni', riepilogo.condizioni, true);
    piePagina();

    return doc;
  }

  function caricaScript(src) {
    return new Promise((resolve, reject) => {
      const el = root.document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = () => reject(new Error('Impossibile caricare ' + src));
      root.document.head.appendChild(el);
    });
  }

  function caricaLibreriaPdf() {
    if (root.jspdf?.jsPDF && root.MONTSERRAT_PDF) return Promise.resolve();
    if (!caricamentoLibreria) {
      caricamentoLibreria = Promise.all(SCRIPT_PDF.map(caricaScript)).catch(err => {
        caricamentoLibreria = null;
        throw err;
      });
    }
    return caricamentoLibreria;
  }

  function creaBlobPdf(riepilogo) {
    return disegnaPdf(root.jspdf.jsPDF, riepilogo, root.MONTSERRAT_PDF).output('blob');
  }

  const mixin = {
    venditaPdfRiepilogo() {
      const id = this.pdfRiepilogo?.venditaId;
      return (this.venditeClienteElenco || []).find(v => v.id === id) || null;
    },

    riepilogoDaVendita(vendita) {
      return costruisciRiepilogo({
        cliente: this.clienteSelezionato?.() || null,
        configurazione: vendita?.configurazione_commerciale,
        catalogo: this.catalogoPrezzi?.(),
        dataVendita: vendita?.data_vendita
      });
    },

    preparaPdfRiepilogo(vendita) {
      if (!vendita?.id) {
        this.pdfRiepilogo = null;
        return false;
      }
      ultimoPdf = null;
      const riepilogo = this.riepilogoDaVendita(vendita);
      this.pdfRiepilogo = {
        venditaId: vendita.id,
        mancanti: riepilogo.mancanti,
        nomeFile: riepilogo.nomeFile || '',
        stato: 'idle',
        errore: ''
      };
      return true;
    },

    apriPdfRiepilogo(vendita) {
      if (this.preparaPdfRiepilogo(vendita)) this.apriFoglioScheda('pdf');
    },

    async generaPdfRiepilogo() {
      const stato = this.pdfRiepilogo;
      if (!stato || stato.stato === 'in_corso' || stato.mancanti.length) return;

      const vendita = this.venditaPdfRiepilogo();
      const riepilogo = vendita ? this.riepilogoDaVendita(vendita) : null;
      if (!riepilogo || riepilogo.mancanti.length) {
        stato.mancanti = riepilogo?.mancanti || ['Vendita non trovata'];
        return;
      }

      stato.stato = 'in_corso';
      stato.errore = '';

      try {
        await caricaLibreriaPdf();
        const doc = disegnaPdf(root.jspdf.jsPDF, riepilogo, root.MONTSERRAT_PDF);
        const blob = doc.output('blob');
        stato.pagine = doc.getNumberOfPages();
        ultimoPdf = new root.File([blob], riepilogo.nomeFile, { type: 'application/pdf' });
        stato.nomeFile = riepilogo.nomeFile;
        stato.dimensione = Math.max(1, Math.round(blob.size / 1024));
        stato.stato = 'pronto';
      } catch (err) {
        stato.stato = 'errore';
        stato.errore = 'PDF non creato: ' + (err?.message || err);
      }
    },

    rigeneraPdfRiepilogo() {
      ultimoPdf = null;
      if (this.pdfRiepilogo) this.pdfRiepilogo.stato = 'idle';
    },

    puoCondividerePdfRiepilogo() {
      const nav = root.navigator;
      return typeof nav?.share === 'function' && typeof nav?.canShare === 'function';
    },

    scaricaPdfRiepilogo() {
      if (!ultimoPdf) return;
      const url = root.URL.createObjectURL(ultimoPdf);
      const link = root.document.createElement('a');
      link.href = url;
      link.download = ultimoPdf.name;
      root.document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => root.URL.revokeObjectURL(url), 60000);
    },

    async condividiPdfRiepilogo() {
      if (!ultimoPdf) return;
      const dati = { files: [ultimoPdf], title: ultimoPdf.name };

      if (!root.navigator.canShare(dati)) {
        this.pdfRiepilogo.errore =
          'Questo dispositivo non può condividere il file: usa Scarica.';
        return;
      }

      try {
        await root.navigator.share(dati);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        this.pdfRiepilogo.errore = 'Condivisione non riuscita: ' + (err?.message || err);
      }
    }
  };

  return {
    mixin,
    euro,
    nomeFilePdf,
    campiMancanti,
    costruisciRiepilogo,
    disegnaPdf,
    creaBlobPdf,
    caricaLibreriaPdf
  };
});
