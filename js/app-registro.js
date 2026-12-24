// js/app-registro.js
// Mixin di appState() con il Registro quote: l'elenco delle quote date (o ancora
// da dare) nel team - quando, per quale vendita, quanto - con la ricerca.
// Un "movimento" e' una quota: chi ha incassato dal cliente (daId) la deve dare
// a chi ne ha diritto (aId). Stesso pattern UMD-lite di js/economic-engine.js.
(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appRegistroMixin = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const centesimi = valore => Math.round((Number(valore) || 0) * 100) / 100;

  function normalizza(testo) {
    return String(testo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  // saldata = il destinatario ha confermato; inviata = segnata come pagata, manca
  // la conferma; aperta = ancora da dare.
  function statoMovimento(riga) {
    if (riga.ricevuta_il) return 'saldata';
    return riga.consegnata_il ? 'inviata' : 'aperta';
  }

  // Le quote di vendite annullate restano solo se i soldi sono gia' passati.
  function componiMovimenti(righe = []) {
    return righe
      .map(r => ({
        id: (r.rete ? 'rete-' : 'quota-') + r.id,
        rete: !!r.rete,
        daId: r.pagamenti?.incassato_da || null,
        aId: r.profilo_id || null,
        importo: centesimi(r.quota_effettiva),
        stato: statoMovimento(r),
        clienteId: r.pagamenti?.vendite?.cliente_id || null,
        clienteNome: r.pagamenti?.vendite?.clienti?.nome || 'Cliente',
        servizio: r.pagamenti?.vendite?.servizio || '',
        venditaAttiva: (r.pagamenti?.vendite?.stato || 'attiva') === 'attiva',
        pagamentoId: r.pagamento_id || null,
        incassoIl: r.pagamenti?.data_pagamento || null,
        ricevutaIl: r.ricevuta_il || null,
        consegnataIl: r.consegnata_il || null
      }))
      .filter(m => m.daId && m.aId && m.daId !== m.aId && m.importo > 0)
      .filter(m => m.venditaAttiva || m.stato === 'saldata')
      .sort((a, b) => dataMovimento(b).localeCompare(dataMovimento(a)));
  }

  // Il giorno in cui la quota e' stata data: quando chi paga l'ha segnata, oppure
  // quando chi la riceve l'ha confermata. Se manca ancora, vale l'incasso.
  function dataMovimento(m) {
    return String(m.consegnataIl || m.ricevutaIl || m.incassoIl || '').slice(0, 10);
  }

  return {
    // Chi vede tutto il team (admin, developer, referente) trova anche i soldi
    // passati tra altri; un venditore solo quelli che lo riguardano.
    registroVedeTutti() {
      return !!this.isAdmin || profiloHaAccessoGlobaleClienti(this.profilo || {});
    },

    async apriRegistro() {
      if (!(await this.confermaUscitaFormCliente())) return;
      this.registroTesto = '';
      this.registroFiltro = 'tutte';
      this.registroLimite = 40;
      this.view = 'registro';
      await this.caricaRegistroQuote();
    },

    async caricaRegistroQuote() {
      const profiloId = this.sessione?.user?.id;
      if (!profiloId) {
        this.registroMovimenti = [];
        return;
      }

      this.registroErrore = '';
      this.registroCaricando = true;

      const pagamento = `pagamenti!inner(incassato_da, stato, data_pagamento,
        vendite!inner(cliente_id, stato, servizio, clienti(nome)))`;
      const quote = () => window.supabaseClient
        .from('pagamento_partecipanti')
        .select(`id, pagamento_id, profilo_id, quota_effettiva, rimborso_costi, ricevuta_il, consegnata_il, ${pagamento}`)
        .gt('quota_effettiva', 0)
        .eq('pagamenti.stato', 'incassato')
        .order('creato_il', { ascending: false })
        .limit(1000);
      const rete = () => window.supabaseClient
        .from('pagamento_quote_rete')
        .select(`id, pagamento_id, a_profilo_id, importo, ricevuta_il, ${pagamento}`)
        .eq('pagamenti.stato', 'incassato')
        .order('creato_il', { ascending: false })
        .limit(1000);

      try {
        const tutti = this.registroVedeTutti();
        const [quoteEsiti, reteEsiti] = await Promise.all([
          Promise.all(tutti ? [quote()] : [
            quote().eq('profilo_id', profiloId).neq('pagamenti.incassato_da', profiloId),
            quote().eq('pagamenti.incassato_da', profiloId).neq('profilo_id', profiloId)
          ]),
          Promise.all(tutti ? [rete()] : [
            rete().eq('a_profilo_id', profiloId).neq('pagamenti.incassato_da', profiloId),
            rete().eq('pagamenti.incassato_da', profiloId).neq('a_profilo_id', profiloId)
          ])
        ]);

        const errore = [...quoteEsiti, ...reteEsiti].find(r => r.error)?.error;
        if (errore) throw errore;

        await this.caricaMappaNomiVenditori();
        this.registroMovimenti = componiMovimenti([
          ...quoteEsiti.flatMap(r => r.data || []).map(q => this.conRimborsoCosti(q)),
          ...reteEsiti.flatMap(r => r.data || []).map(q => ({
            ...q, quota_effettiva: q.importo, profilo_id: q.a_profilo_id, rete: true
          }))
        ]);
      } catch (errore) {
        this.registroErrore = errore?.message || 'Connessione non disponibile.';
      } finally {
        this.registroCaricando = false;
      }
    },

    registroNome(id) {
      return id === this.sessione?.user?.id ? 'Tu' : (this.nomeVenditorePerId(id) || 'Venditore');
    },

    // Ogni parola cercata deve stare nel cliente o in una delle due persone:
    // "nicola adioro" trova la quota di Nicola per Adioro.
    registroTrovate() {
      const parole = normalizza(this.registroTesto).split(/\s+/).filter(Boolean);
      if (!parole.length) return this.registroMovimenti;
      return this.registroMovimenti.filter(m => {
        const testo = normalizza([m.clienteNome, this.nomeVenditorePerId(m.daId), this.nomeVenditorePerId(m.aId)].join(' '));
        return parole.every(parola => testo.includes(parola));
      });
    },

    registroTotali() {
      return this.registroTrovate().reduce((t, m) => {
        const chiave = m.stato === 'aperta' ? 'daDare' : 'date';
        t[chiave] = centesimi(t[chiave] + m.importo);
        return t;
      }, { date: 0, daDare: 0 });
    },

    registroElenco() {
      return this.registroTrovate().filter(m =>
        this.registroFiltro === 'tutte' || (this.registroFiltro === 'aperte') === (m.stato === 'aperta')
      );
    },

    // Prima quelle ancora da dare, poi quelle date mese per mese.
    registroGruppi() {
      const elenco = this.registroElenco();
      const ordinato = [...elenco.filter(m => m.stato === 'aperta'), ...elenco.filter(m => m.stato !== 'aperta')];
      const gruppi = [];
      ordinato.slice(0, this.registroLimite).forEach(m => {
        const chiave = m.stato === 'aperta' ? 'aperte' : dataMovimento(m).slice(0, 7);
        let gruppo = gruppi.find(g => g.chiave === chiave);
        if (!gruppo) {
          const nome = chiave === 'aperte' ? 'Ancora da dare' : formattaMese(chiave + '-01T12:00:00');
          gruppi.push(gruppo = { chiave, nome, righe: [] });
        }
        gruppo.righe.push(m);
      });
      return gruppi;
    },

    registroDirezione(m) {
      return this.registroNome(m.daId) + ' → ' + this.registroNome(m.aId) + (m.rete ? ' · quota di rete' : '');
    },

    registroQuando(m) {
      const giorno = iso => {
        const data = new Date(iso);
        return !iso || Number.isNaN(data.getTime()) ? '' : new Intl.DateTimeFormat('it-IT', {
          day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome'
        }).format(data);
      };
      if (m.stato === 'aperta') return m.incassoIl ? 'Incassata dal cliente il ' + giorno(m.incassoIl) : 'Da dare';
      return 'Data il ' + giorno(m.consegnataIl || m.ricevutaIl) + (m.stato === 'inviata' ? ' · da confermare' : '');
    },

    // Funzioni pure, esposte per i test.
    _registroPuri: { componiMovimenti }
  };
});
