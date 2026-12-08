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
  const LIME = [200, 255, 61];
  const NERO = [17, 17, 17];
  const CARTA = [244, 241, 234];
  const CARD = [251, 250, 246];
  const BORDO = [196, 191, 180];
  const RIGA = [222, 217, 206];
  const GRIGIO = [84, 84, 76];
  const GRIGIO_CHIARO = [214, 214, 205];
  const VERDE = [30, 125, 50];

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

    return {
      mancanti: [],
      cliente: String(cliente.nome).trim(),
      referente: String(cliente.referente).trim(),
      durata: `${durata} ${durata === 1 ? 'anno' : 'anni'}`,
      data: dataIt(dataVendita),
      titolo: `Il tuo sito ${formula.nome}`,
      scelte,
      canone,
      totale: canoneTotale + extra,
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
    const M = 15;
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
      subject: 'Riepilogo delle scelte e dei costi'
    });

    const sfondo = () => {
      doc.setFillColor(...CARD);
      doc.rect(0, 0, W, H, 'F');
    };

    const piePagina = () => {
      testo('b', 9.5, GRIGIO);
      doc.text(
        'Riepilogo delle scelte e dei costi. Non è una fattura.',
        W / 2,
        H - 12,
        { align: 'center' }
      );
    };

    const marchio = (y) => {
      doc.setFillColor(...NERO);
      doc.roundedRect(M, y - 7.5, 11, 11, 2.6, 2.6, 'F');
      doc.setFillColor(...LIME);
      doc.circle(M + 5.5, y - 2, 2.6, 'F');
      testo('xb', 14, NERO);
      doc.text('Landing Evolution', M + 15, y);
      testo('b', 11, GRIGIO);
      doc.text(riepilogo.data, W - M, y, { align: 'right' });
    };

    sfondo();
    let y = 19;
    marchio(y);

    y += 16;
    testo('xb', 9.5, GRIGIO);
    spaziato('RIEPILOGO ORDINE', M, y, undefined, 1);
    y += 10;
    testo('xb', 27, NERO);
    doc.text(riepilogo.titolo, M, y);

    y += 9;
    const altezzaChi = 23;
    doc.setFillColor(...CARTA);
    doc.setDrawColor(...BORDO);
    doc.setLineWidth(0.35);
    doc.roundedRect(M, y, larghezza, altezzaChi, 3.5, 3.5, 'FD');
    const colonna = larghezza / 3;
    [
      ['Cliente', riepilogo.cliente],
      ['Referente', riepilogo.referente],
      ['Durata', riepilogo.durata]
    ].forEach(([etichetta, valore], i) => {
      const x = M + 6 + colonna * i;
      testo('b', 8.5, GRIGIO);
      spaziato(etichetta.toUpperCase(), x, y + 8.5, undefined, 0.6);
      testo('xb', 12.5, NERO);
      doc.text(doc.splitTextToSize(valore, colonna - 8)[0], x, y + 16.5);
    });
    y += altezzaChi + 10;

    const H_PREFERITA = 12.5;
    const H_MASSIMA = 16.5;
    const H_MINIMA = 10.8;
    const altezzaTotale = 32;
    const yTotaleFondo = H - 16 - 6 - altezzaTotale;
    const nRighe = riepilogo.scelte.length + riepilogo.canone.length;
    const ingombroTitoli = 2 * 11;
    const hUnaPagina = (yTotaleFondo - 4 - y - ingombroTitoli) / nRighe;
    const unaPagina = hUnaPagina >= H_MINIMA;
    const hRiga = unaPagina ? Math.min(H_MASSIMA, hUnaPagina) : H_PREFERITA;
    const ingrandimento = Math.max(1, Math.min(1.22, hRiga / H_PREFERITA));

    const titoloSezione = (etichetta) => {
      testo('xb', 9.5, NERO);
      spaziato(etichetta.toUpperCase(), M, y, undefined, 1);
      y += 3.5;
    };

    const disegnaBlocco = (voci) => {
      const alto = voci.length * hRiga;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDO);
      doc.setLineWidth(0.35);
      doc.roundedRect(M, y, larghezza, alto, 3.5, 3.5, 'FD');

      const ptNome = 11.5 * ingrandimento;
      const ptNota = 9 * ingrandimento;
      const altNome = ptNome * PT * 0.72;
      const altNota = ptNota * PT * 0.72;
      const stacco = 2;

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
        doc.text(voce.nome, M + 6, baseNome);

        if (voce.etichetta) {
          const xNome = M + 6 + doc.getTextWidth(voce.nome) + 3;
          testo('xb', 9 * ingrandimento, NERO);
          const largEtichetta = doc.getTextWidth(voce.etichetta) + 5;
          doc.setFillColor(...LIME);
          doc.roundedRect(xNome, baseNome - altNome - 1.4, largEtichetta, altNome + 2.8, 2.6, 2.6, 'F');
          doc.text(voce.etichetta, xNome + 2.5, baseNome - 0.05);
        }

        if (voce.nota) {
          testo('b', ptNota, GRIGIO);
          doc.text(voce.nota, M + 6, baseNota);
        }

        testo(forte ? 'xb' : 'b', ptNome, voce.sconto ? VERDE : NERO);
        doc.text(euro(voce.importo), W - M - 6, baseNome, { align: 'right' });

        if (i < voci.length - 1) {
          doc.setDrawColor(...RIGA);
          doc.setLineWidth(0.25);
          doc.line(M + 6, yr + hRiga, W - M - 6, yr + hRiga);
        }
      });

      y += alto + 8;
    };

    const disegnaTotale = (yTot) => {
      doc.setFillColor(...NERO);
      doc.roundedRect(M, yTot, larghezza, altezzaTotale, 4.5, 4.5, 'F');
      testo('xb', 9.5, LIME);
      spaziato('TOTALE CONTRATTO', M + 9, yTot + 12.5, undefined, 1);
      testo('b', 9.5, GRIGIO_CHIARO);
      const dettaglio = doc.splitTextToSize(riepilogo.dettaglioTotale, 88);
      doc.text(dettaglio.slice(0, 2), M + 9, yTot + 19.5);
      testo('xb', 30, LIME);
      doc.text(euro(riepilogo.totale), W - M - 9, yTot + 21, { align: 'right' });
    };

    titoloSezione('Cosa hai scelto');
    disegnaBlocco(riepilogo.scelte);

    if (!unaPagina) {
      piePagina();
      doc.addPage();
      sfondo();
      y = 19;
      marchio(y);
      y += 16;
      testo('xb', 9.5, GRIGIO);
      spaziato('RIEPILOGO ORDINE · CONTINUA', M, y, undefined, 1);
      y += 10;
      testo('xb', 20, NERO);
      doc.text(`${riepilogo.cliente} · ${riepilogo.titolo}`, M, y, { maxWidth: larghezza });
      y += 12;
    }

    titoloSezione('Il canone');
    disegnaBlocco(riepilogo.canone);

    disegnaTotale(unaPagina ? yTotaleFondo : y + 2);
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
