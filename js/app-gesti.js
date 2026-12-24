// Gesti touch: scorri una riga per le azioni rapide, tira giù per aggiornare,
// numero delle cose da fare sull'icona dell'app.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.appGestiMixin = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LARGHEZZA_AZIONE = 82;
  const SOGLIA_AGGIORNA = 64;
  const VISTE_AGGIORNA = ['lista', 'admin', 'agenda', 'clienti', 'quote', 'registro'];
  const SOPRA_LA_PAGINA =
    '.economy-modal-overlay, .quick-action-overlay, .plus-overlay, .modal-overlay, ' +
    '.mobile-tabbar, .cli-sheet, .cli-sheetbg, input, textarea, select, [contenteditable="true"]';

  // Stato del dito: fuori da Alpine, cambia a ogni movimento.
  const riga = { el: null, box: null, x: 0, y: 0, base: 0, largo: 0, pos: 0, dito: 0, presa: false, azioni: [] };
  let aperta = null;
  let bloccaClickFino = 0;
  const tira = { attivo: false, presa: false, x: 0, y: 0, corsa: 0 };

  const senzaAnimazioni = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vibra = () => { try { navigator.vibrate?.(10); } catch (_) { /* non supportato */ } };

  // Oltre l'ultima azione la riga oppone resistenza.
  function posizioneRiga(base, dx, largo) {
    const pos = Math.min(0, base + dx);
    return pos < -largo ? -largo + (pos + largo) * 0.45 : pos;
  }

  // chiudi | apri | esegui. "esegui" (scorrimento lungo) solo per Incassa e
  // Registra, che aprono una schermata: il resto vuole sempre un tocco.
  // pos e' lo spostamento del dito, senza la resistenza mostrata a video.
  function esitoScorrimento({ pos, base, largo, larghezzaRiga, lungoConsentito }) {
    if (lungoConsentito && -pos >= Math.max(largo + 30, larghezzaRiga * 0.6)) return 'esegui';
    const soglia = base < 0 ? largo * 0.7 : largo * 0.4;
    return -pos >= soglia ? 'apri' : 'chiudi';
  }

  function corsaAggiorna(dy) {
    return Math.min(96, Math.max(0, dy) * 0.5);
  }

  return {
    aggiornandoTirando: false,

    clientePerGesti(clienteId) {
      return (this.clienti || []).find(c => c.id === clienteId) ||
        (this.adminClienti || []).find(c => c.id === clienteId) || null;
    },

    // Azioni di una riga, dalla meno alla più importante (l'ultima sta sul
    // bordo destro ed è quella dello scorrimento lungo).
    azioniScorri(tipo, id) {
      const evento = tipo === 'evento' ? this.eventiAgenda().find(e => e.id === id) : null;
      if (tipo === 'evento' && !evento) return [];
      const cliente = this.clientePerGesti(evento ? evento.clienteId : id);

      const numero = cliente ? this.telefonoPulito(cliente) : '';
      const chiama = numero && {
        testo: 'Chiama', esegui: () => { window.location.href = 'tel:' + numero; }
      };
      const link = cliente ? this.whatsappCliente(cliente) : '';
      const whatsapp = link && {
        testo: 'WhatsApp', esegui: () => window.open(link, '_blank', 'noopener')
      };

      if (!evento) {
        if (!cliente) return [];
        return [
          { testo: 'Altro', esegui: () => this.apriAzioniCliente(cliente.id) }, chiama, whatsapp
        ].filter(Boolean);
      }

      if (evento.tipo === 'contatto') {
        return [
          chiama,
          !evento.brief && { testo: 'Domani', esegui: () => this.rimandaContattoDomani(evento) },
          { testo: 'Fatto', esegui: () => this.completaContattoAgenda(evento) }
        ].filter(Boolean);
      }
      if (evento.tipo === 'rata' || evento.tipo === 'mancante') {
        return [chiama, whatsapp, {
          testo: evento.tipo === 'mancante' ? 'Registra' : 'Incassa',
          lungo: true,
          esegui: () => this.apriIncassoAgenda(evento)
        }].filter(Boolean);
      }
      if (evento.tipo === 'rinnovo') return [chiama, whatsapp].filter(Boolean);
      return [];
    },

    // Stessa ora del contatto originale (o le 9 se non c'era), da domani.
    dataContattoDomani(dataOra, adesso = new Date()) {
      const prima = dataOra ? new Date(dataOra) : null;
      const valida = prima && !Number.isNaN(prima.getTime());
      const domani = new Date(adesso);
      domani.setDate(domani.getDate() + 1);
      domani.setHours(valida ? prima.getHours() : 9, valida ? prima.getMinutes() : 0, 0, 0);
      return domani;
    },

    async rimandaContattoDomani(evento) {
      if (!evento?.clienteId || this._rimandandoContatto) return;
      this._rimandandoContatto = true;
      try {
        const { error } = await window.supabaseClient.rpc('imposta_prossimo_contatto_cliente', {
          p_cliente_id: evento.clienteId,
          p_data: this.dataContattoDomani(evento.dataOra).toISOString()
        });
        if (error) {
          this.mostraToast('error', 'Contatto non rimandato', error.message);
          return;
        }
        this.mostraToast('success', 'Rimandato a domani', evento.clienteNome || '');
        await this.caricaClienti();
      } catch (err) {
        this.mostraToast('error', 'Contatto non rimandato', err?.message || String(err));
      } finally {
        this._rimandandoContatto = false;
      }
    },

    aggiornaBadgeApp() {
      if (typeof navigator === 'undefined' || !navigator.setAppBadge) return;
      const n = this.sessione ? this.agendaDaFareNav() : 0;
      const esito = n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge();
      esito?.catch?.(() => {});
    },

    // Su una riga che scorre (o con una riga aperta) il gesto Home -> Profilo
    // non deve partire: vince la riga.
    gestoRigaInCorso(target) {
      return !!aperta || !!target?.closest?.('[data-scorri]');
    },

    chiudiRigaScorri(subito = false) {
      const el = aperta || riga.el;
      aperta = null;
      riga.el = null;
      riga.presa = false;
      if (!el) return;
      const box = el.querySelector(':scope > .scorri-azioni');
      el.classList.remove('scorri-in-corso');
      if (subito || senzaAnimazioni()) {
        el.style.transition = el.style.transform = '';
        box?.remove();
        return;
      }
      el.style.transition = 'transform 200ms cubic-bezier(.22,.61,.36,1)';
      el.style.transform = 'translate3d(0,0,0)';
      window.setTimeout(() => {
        if (aperta === el || riga.el === el) return;
        el.style.transition = el.style.transform = '';
        box?.remove();
      }, 210);
    },

    preparaAzioniRiga(el, azioni) {
      el.querySelector(':scope > .scorri-azioni')?.remove();
      const box = document.createElement('span');
      box.className = 'scorri-azioni';
      // Le stesse azioni hanno già un tasto o stanno nella scheda.
      box.setAttribute('aria-hidden', 'true');
      azioni.forEach((azione, i) => {
        const tasto = document.createElement('span');
        tasto.className = 'scorri-azione' + (i === azioni.length - 1 ? ' principale' : '');
        tasto.textContent = azione.testo;
        tasto.addEventListener('click', evento => {
          evento.preventDefault();
          evento.stopPropagation();
          this.chiudiRigaScorri();
          azione.esegui();
        });
        box.appendChild(tasto);
      });
      box.style.width = azioni.length * LARGHEZZA_AZIONE + 'px';
      el.appendChild(box);
      return box;
    },

    avviaGesti() {
      const app = document.getElementById('app');
      if (!app || !('ontouchstart' in window)) return;

      app.addEventListener('touchstart', e => this.gestoInizio(e), { passive: true, capture: true });
      app.addEventListener('touchmove', e => this.gestoMuovi(e), { passive: false });
      app.addEventListener('touchend', () => this.gestoFine());
      app.addEventListener('touchcancel', () => this.gestoAnnulla());
      // Il tocco che chiude una riga non deve anche aprire la scheda.
      app.addEventListener('click', e => {
        if (Date.now() < bloccaClickFino && !e.target.closest('.scorri-azione')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.aggiornaBadgeApp();
      });
    },

    gestoInizio(e) {
      tira.attivo = false;
      riga.el = null;
      if (e.touches.length !== 1) return this.gestoAnnulla();
      const t = e.touches[0];
      const target = e.target;

      if (aperta && !aperta.isConnected) aperta = null;
      if (aperta && !target.closest('.scorri-azioni') && !aperta.contains(target)) {
        this.chiudiRigaScorri();
        bloccaClickFino = Date.now() + 400;
        return;
      }

      const el = target.closest('[data-scorri]');
      if (el && !target.closest('.scorri-azioni')) {
        const eraAperta = el === aperta;
        Object.assign(riga, {
          el, x: t.clientX, y: t.clientY, presa: false,
          base: eraAperta ? -riga.largo : 0, pos: eraAperta ? -riga.largo : 0,
          dito: eraAperta ? -riga.largo : 0
        });
      }

      const lista = target.closest('.home-attention-list');
      tira.attivo = !aperta && !this.aggiornandoTirando &&
        VISTE_AGGIORNA.includes(this.view) && !this.clientiFoglio &&
        !target.closest(SOPRA_LA_PAGINA) &&
        document.getElementById('app').scrollTop <= 0 && !(lista?.scrollTop > 0);
      Object.assign(tira, { presa: false, x: t.clientX, y: t.clientY, corsa: 0 });
    },

    gestoMuovi(e) {
      const t = e.touches[0];
      if (!t) return;

      if (tira.attivo) {
        const dx = t.clientX - tira.x;
        const dy = t.clientY - tira.y;
        if (!tira.presa && Math.max(Math.abs(dx), Math.abs(dy)) >= 5) {
          if (dy > Math.abs(dx) * 1.2 && e.cancelable) {
            tira.presa = true;
            riga.el = null;
          } else tira.attivo = false;
        }
        if (tira.presa) {
          if (e.cancelable) e.preventDefault();
          const prima = tira.corsa;
          tira.corsa = corsaAggiorna(dy);
          if (prima < SOGLIA_AGGIORNA && tira.corsa >= SOGLIA_AGGIORNA) vibra();
          this.mostraTira(tira.corsa);
          return;
        }
      }

      if (!riga.el) return;
      const dx = t.clientX - riga.x;
      const dy = t.clientY - riga.y;
      if (!riga.presa) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        const verso = riga.base < 0 || dx < 0;
        if (Math.abs(dx) <= Math.abs(dy) * 1.2 || !verso) {
          if (riga.el === aperta) this.chiudiRigaScorri();
          riga.el = null;
          return;
        }
        if (riga.el !== aperta) {
          const azioni = this.azioniScorri(riga.el.dataset.scorri, riga.el.dataset.scorriId);
          if (!azioni.length) { riga.el = null; return; }
          riga.azioni = azioni;
          riga.largo = azioni.length * LARGHEZZA_AZIONE;
          riga.box = this.preparaAzioniRiga(riga.el, azioni);
        }
        riga.presa = true;
        riga.el.classList.add('scorri-in-corso');
        riga.el.style.transition = 'none';
      }

      if (e.cancelable) e.preventDefault();
      const prima = this.esitoRiga();
      riga.dito = Math.min(0, riga.base + dx);
      riga.pos = posizioneRiga(riga.base, dx, riga.largo);
      riga.el.style.transform = `translate3d(${riga.pos}px,0,0)`;
      const ora = this.esitoRiga();
      if (ora !== prima && ora === 'esegui') vibra();
      riga.box.classList.toggle('lungo', ora === 'esegui');
    },

    esitoRiga() {
      return esitoScorrimento({
        pos: riga.dito, base: riga.base, largo: riga.largo,
        larghezzaRiga: riga.el.offsetWidth,
        lungoConsentito: !!riga.azioni[riga.azioni.length - 1]?.lungo
      });
    },

    gestoFine() {
      if (tira.presa) {
        const parte = tira.corsa >= SOGLIA_AGGIORNA;
        tira.attivo = tira.presa = false;
        if (parte) this.aggiornaTirando();
        else this.mostraTira(0);
        return;
      }
      tira.attivo = false;
      if (!riga.el) return;

      if (!riga.presa) {
        // Tocco semplice: se la riga era aperta si chiude e basta.
        if (riga.el === aperta) {
          this.chiudiRigaScorri();
          bloccaClickFino = Date.now() + 400;
        }
        riga.el = null;
        return;
      }

      bloccaClickFino = Date.now() + 400;
      const esito = this.esitoRiga();
      const el = riga.el;
      const principale = riga.azioni[riga.azioni.length - 1];
      riga.presa = false;
      if (esito === 'apri') {
        aperta = el;
        el.style.transition = senzaAnimazioni() ? 'none' : 'transform 200ms cubic-bezier(.22,.61,.36,1)';
        el.style.transform = `translate3d(${-riga.largo}px,0,0)`;
        return;
      }
      aperta = null;
      this.chiudiRigaScorri();
      if (esito === 'esegui') principale.esegui();
    },

    gestoAnnulla() {
      if (tira.presa) this.mostraTira(0);
      tira.attivo = tira.presa = false;
      this.chiudiRigaScorri();
    },

    mostraTira(corsa) {
      const el = document.getElementById('tira-aggiorna');
      if (!el) return;
      el.classList.toggle('visibile', corsa > 0);
      el.classList.toggle('pronto', corsa >= SOGLIA_AGGIORNA);
      el.style.setProperty('--corsa', corsa + 'px');
      el.style.setProperty('--giro', Math.round(corsa / SOGLIA_AGGIORNA * 270) + 'deg');
    },

    async aggiornaTirando() {
      if (this.aggiornandoTirando) return;
      this.aggiornandoTirando = true;
      this.mostraTira(SOGLIA_AGGIORNA);
      try {
        await Promise.all([
          this.ricaricaVista(),
          new Promise(ok => setTimeout(ok, 500)) // mai un lampo
        ]);
      } catch (err) {
        this.mostraToast('error', 'Aggiornamento non riuscito', err?.message || String(err));
      } finally {
        this.aggiornandoTirando = false;
        this.mostraTira(0);
        this.aggiornaBadgeApp();
      }
    },

    async ricaricaVista() {
      if (this.view === 'quote') {
        await this.caricaQuoteAperte();
        await this.caricaQuoteConfermateRecenti();
      } else if (this.view === 'registro') {
        await this.caricaRegistroQuote();
      } else if (this.view === 'clienti') {
        await Promise.all([this.caricaClienti(), this.caricaAlberoClienti()]);
      } else {
        await this.aggiornaHomeInBackground();
      }
    },

    // Funzioni pure, esposte per i test.
    _gestiPuri: { posizioneRiga, esitoScorrimento, corsaAggiorna }
  };
});
