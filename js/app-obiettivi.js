(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.appObiettiviMixin = api.mixin;
    root.obiettiviApi = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MESI = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
  ];
  const TIPI = ['mese', 'trimestre', 'semestre', 'anno', 'date'];
  const MESI_MASSIMI_RECUPERO = 12;

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function iso(anno, mese, giorno) {
    return `${anno}-${pad(mese)}-${pad(giorno)}`;
  }

  function ultimoGiornoMese(anno, mese) {
    return new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  }

  function parti(dataISO) {
    const m = String(dataISO || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? { anno: Number(m[1]), mese: Number(m[2]), giorno: Number(m[3]) } : null;
  }

  function giorniTra(da, a) {
    const p = parti(da);
    const q = parti(a);
    if (!p || !q) return 0;
    return Math.round(
      (Date.UTC(q.anno, q.mese - 1, q.giorno) - Date.UTC(p.anno, p.mese - 1, p.giorno)) / 86400000
    );
  }

  function formattaGiornoMese(dataISO) {
    const p = parti(dataISO);
    return p ? `${pad(p.giorno)}/${pad(p.mese)}/${p.anno}` : '';
  }

  // Periodo di calendario che contiene la data di oggi. "date" non ha un
  // periodo proprio: lo sceglie il venditore.
  function periodoCalendario(tipo, oggiISO) {
    const p = parti(oggiISO);
    if (!p || !TIPI.includes(tipo) || tipo === 'date') return null;

    if (tipo === 'mese') {
      return { inizio: iso(p.anno, p.mese, 1), fine: iso(p.anno, p.mese, ultimoGiornoMese(p.anno, p.mese)) };
    }
    if (tipo === 'trimestre') {
      const primo = Math.floor((p.mese - 1) / 3) * 3 + 1;
      return { inizio: iso(p.anno, primo, 1), fine: iso(p.anno, primo + 2, ultimoGiornoMese(p.anno, primo + 2)) };
    }
    if (tipo === 'semestre') {
      const primo = p.mese <= 6 ? 1 : 7;
      return { inizio: iso(p.anno, primo, 1), fine: iso(p.anno, primo + 5, ultimoGiornoMese(p.anno, primo + 5)) };
    }
    return { inizio: iso(p.anno, 1, 1), fine: iso(p.anno, 12, 31) };
  }

  function nomePeriodo(tipo, inizio, fine) {
    const p = parti(inizio);
    if (!p) return 'Obiettivo';
    if (tipo === 'mese') return `${MESI[p.mese - 1]} ${p.anno}`;
    if (tipo === 'trimestre') return `${Math.floor((p.mese - 1) / 3) + 1}° trimestre ${p.anno}`;
    if (tipo === 'semestre') return `${p.mese <= 6 ? 1 : 2}° semestre ${p.anno}`;
    if (tipo === 'anno') return `Anno ${p.anno}`;
    return `Dal ${formattaGiornoMese(inizio)} al ${formattaGiornoMese(fine)}`;
  }

  // Stato di un obiettivo alla data di oggi, dato il venduto del suo periodo.
  //   programmato: il periodo non e' ancora iniziato
  //   in_corso: periodo aperto (raggiunto=true se ha gia' superato l'importo)
  //   raggiunto / non_raggiunto: periodo chiuso
  function statoObiettivo(obiettivo, venduto, oggiISO) {
    const importo = Number(obiettivo.importo) || 0;
    const valore = Number(venduto) || 0;
    const percentuale = importo > 0 ? Math.round(valore / importo * 100) : 0;
    const raggiunto = importo > 0 && valore >= importo;
    let stato = 'in_corso';

    if (oggiISO > obiettivo.data_fine) stato = raggiunto ? 'raggiunto' : 'non_raggiunto';
    else if (oggiISO < obiettivo.data_inizio) stato = 'programmato';

    return {
      stato,
      raggiunto,
      percentuale,
      barra: Math.max(0, Math.min(100, percentuale)),
      giorniResidui: stato === 'in_corso' ? giorniTra(oggiISO, obiettivo.data_fine) : 0,
      giorniAllInizio: stato === 'programmato' ? giorniTra(oggiISO, obiettivo.data_inizio) : 0
    };
  }

  // Mesi di calendario (dal primo del mese della regola fino al mese di oggi)
  // per cui la regola non ha ancora una riga. Recupera al massimo gli ultimi
  // 12 mesi, cosi' una regola dimenticata per anni non genera decine di righe.
  function mesiMancantiRegola(regola, righeEsistenti, oggiISO) {
    if (!regola?.attiva) return [];
    const dal = parti(regola.dal);
    const oggi = parti(oggiISO);
    if (!dal || !oggi) return [];

    const gia = new Set(
      (righeEsistenti || [])
        .filter(r => r.ricorrente_id === regola.id)
        .map(r => String(r.data_inizio).slice(0, 10))
    );

    const mesiTotali = (oggi.anno - dal.anno) * 12 + (oggi.mese - dal.mese);
    const partenza = Math.max(0, mesiTotali - (MESI_MASSIMI_RECUPERO - 1));
    const risultato = [];

    for (let i = partenza; i <= mesiTotali; i++) {
      const indice = (dal.anno * 12 + dal.mese - 1) + i;
      const anno = Math.floor(indice / 12);
      const mese = (indice % 12) + 1;
      const inizio = iso(anno, mese, 1);
      if (gia.has(inizio)) continue;
      risultato.push({ inizio, fine: iso(anno, mese, ultimoGiornoMese(anno, mese)) });
    }

    return risultato;
  }

  function validaNuovoObiettivo(form, oggiISO) {
    const importo = Number(String(form.importo ?? '').replace(',', '.'));
    if (!Number.isFinite(importo) || importo <= 0) return { errore: 'Scrivi un importo maggiore di zero.' };
    if (importo > 10000000) return { errore: 'L\'importo è troppo alto.' };
    if (!TIPI.includes(form.tipo)) return { errore: 'Scegli il periodo.' };

    if (form.tipo === 'date') {
      if (!parti(form.inizio) || !parti(form.fine)) return { errore: 'Scegli la data di inizio e di fine.' };
      if (form.fine < form.inizio) return { errore: 'La fine non può essere prima dell\'inizio.' };
      if (form.fine < oggiISO) return { errore: 'La data di fine è già passata.' };
      return { importo, inizio: form.inizio, fine: form.fine, ricorrente: false };
    }

    const periodo = periodoCalendario(form.tipo, oggiISO);
    return {
      importo,
      inizio: periodo.inizio,
      fine: periodo.fine,
      ricorrente: form.tipo === 'mese' && Boolean(form.ripeti)
    };
  }

  const mixin = {
    obiettivi: [],
    obiettiviRicorrenti: [],
    obiettiviCaricati: false,
    venditeObiettiviPronte: false,
    erroreObiettivi: '',
    obiettivoFormAperto: false,
    obiettivoForm: { importo: '', tipo: 'mese', inizio: '', fine: '', ripeti: false },
    obiettivoErroreForm: '',
    obiettivoInSalvataggio: false,
    obiettivoModificaId: '',
    obiettivoModificaImporto: '',
    obiettiviTipi: [
      { valore: 'mese', label: 'Mese' },
      { valore: 'trimestre', label: 'Trimestre' },
      { valore: 'semestre', label: 'Semestre' },
      { valore: 'anno', label: 'Anno' },
      { valore: 'date', label: 'Date libere' }
    ],

    vedeObiettivi() {
      return Boolean(this.sessione) && this.profilo?.ruolo !== 'developer';
    },

    // L'admin non passa da caricaStatisticheVenditore (che e' del venditore):
    // per i suoi obiettivi servono solo le sue vendite, lette direttamente.
    async caricaObiettiviAdmin() {
      const profiloId = this.sessione?.user?.id;
      if (!profiloId) return;

      try {
        const { data, error } = await window.supabaseClient
          .from('vendite')
          .select('id,cliente_id,importo_vendita,stato,venditore_id,data_vendita')
          .eq('venditore_id', profiloId);
        if (error) throw error;
        this.venditeProprieObiettivi = data || [];
        this.venditeObiettiviPronte = true;
      } catch (errore) {
        console.warn('Vendite per gli obiettivi non disponibili:', errore?.message || errore);
        this.erroreObiettivi = 'Non riesco a calcolare il venduto per gli obiettivi.';
      }

      await this.caricaObiettivi();
    },

    async caricaObiettivi() {
      if (!this.sessione?.user?.id) return;
      this.erroreObiettivi = '';

      try {
        const db = window.supabaseClient;
        const [elenco, regole] = await Promise.all([
          db.from('obiettivi_venditore')
            .select('id,importo,tipo,data_inizio,data_fine,ricorrente_id')
            .eq('profilo_id', this.sessione.user.id)
            .order('data_fine', { ascending: true }),
          db.from('obiettivi_ricorrenti')
            .select('id,importo,attiva,dal')
            .eq('profilo_id', this.sessione.user.id)
        ]);

        if (elenco.error) throw elenco.error;
        if (regole.error) throw regole.error;

        this.obiettivi = elenco.data || [];
        this.obiettiviRicorrenti = regole.data || [];
        await this.rigeneraObiettiviRicorrenti();
        this.obiettiviCaricati = true;
      } catch (errore) {
        console.warn('Obiettivi non disponibili:', errore?.message || errore);
        this.erroreObiettivi = 'Non riesco a caricare gli obiettivi. Riprova tra poco.';
      }
    },

    async rigeneraObiettiviRicorrenti() {
      const oggi = this.dataISOOggi();
      const nuove = [];

      this.obiettiviRicorrenti.forEach(regola => {
        mesiMancantiRegola(regola, this.obiettivi, oggi).forEach(mese => {
          nuove.push({
            profilo_id: this.sessione.user.id,
            importo: regola.importo,
            tipo: 'mese',
            data_inizio: mese.inizio,
            data_fine: mese.fine,
            ricorrente_id: regola.id
          });
        });
      });

      if (!nuove.length) return;

      const { data, error } = await window.supabaseClient
        .from('obiettivi_venditore')
        .upsert(nuove, { onConflict: 'ricorrente_id,data_inizio', ignoreDuplicates: true })
        .select('id,importo,tipo,data_inizio,data_fine,ricorrente_id');

      if (error) throw error;
      this.obiettivi = this.obiettivi.concat(data || []);
    },

    obiettiviDecorati() {
      const oggi = this.dataISOOggi();
      return this.obiettivi.map(ob => {
        const venduto = this.vendutoObiettivo(ob);
        return {
          ...ob,
          importo: Number(ob.importo) || 0,
          venduto,
          titolo: nomePeriodo(ob.tipo, ob.data_inizio, ob.data_fine),
          ricorrente: Boolean(ob.ricorrente_id),
          ...statoObiettivo(ob, venduto, oggi)
        };
      });
    },

    obiettiviAttivi() {
      return this.obiettiviDecorati()
        .filter(ob => ob.stato === 'in_corso' || ob.stato === 'programmato')
        .sort((a, b) => a.data_fine.localeCompare(b.data_fine) || a.data_inizio.localeCompare(b.data_inizio));
    },

    obiettiviChiusi() {
      return this.obiettiviDecorati()
        .filter(ob => ob.stato === 'raggiunto' || ob.stato === 'non_raggiunto')
        .sort((a, b) => b.data_fine.localeCompare(a.data_fine));
    },

    riepilogoObiettivi() {
      const chiusi = this.obiettiviChiusi();
      return { totale: chiusi.length, raggiunti: chiusi.filter(ob => ob.stato === 'raggiunto').length };
    },

    testoObiettivoRiga(ob) {
      const base = ob.stato === 'programmato'
        ? `Parte tra ${ob.giorniAllInizio} ${ob.giorniAllInizio === 1 ? 'giorno' : 'giorni'}`
        : `${ob.percentuale}% · ${ob.giorniResidui === 0 ? 'scade oggi' : ob.giorniResidui + (ob.giorniResidui === 1 ? ' giorno rimasto' : ' giorni rimasti')}`;
      return ob.ricorrente ? `${base} · si ripete ogni mese` : base;
    },

    testoPeriodoNuovoObiettivo() {
      const f = this.obiettivoForm;
      if (f.tipo === 'date') return 'Scegli tu inizio e fine.';
      const periodo = periodoCalendario(f.tipo, this.dataISOOggi());
      const testo = `Conta le vendite dal ${formattaGiornoMese(periodo.inizio)} al ${formattaGiornoMese(periodo.fine)}.`;
      return f.tipo === 'mese' && f.ripeti ? `${testo} Poi riparte ogni mese con lo stesso importo.` : testo;
    },

    async apriObiettivi() {
      if (!(await this.confermaUscitaFormCliente())) return;
      this.view = 'obiettivi';
      this.obiettivoFormAperto = false;
      this.obiettivoErroreForm = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (!this.obiettiviCaricati) await this.caricaObiettivi();
    },

    apriFormObiettivo() {
      this.obiettivoForm = { importo: '', tipo: 'mese', inizio: this.dataISOOggi(), fine: '', ripeti: false };
      this.obiettivoErroreForm = '';
      this.obiettivoFormAperto = true;
    },

    impostaTipoObiettivo(tipo) {
      this.obiettivoForm.tipo = tipo;
      if (tipo !== 'mese') this.obiettivoForm.ripeti = false;
    },

    async creaObiettivo() {
      if (this.obiettivoInSalvataggio) return;
      const esito = validaNuovoObiettivo(this.obiettivoForm, this.dataISOOggi());
      if (esito.errore) {
        this.obiettivoErroreForm = esito.errore;
        return;
      }

      this.obiettivoInSalvataggio = true;
      this.obiettivoErroreForm = '';
      const db = window.supabaseClient;
      const profiloId = this.sessione.user.id;

      try {
        if (esito.ricorrente) {
          const { data: regola, error: erroreRegola } = await db
            .from('obiettivi_ricorrenti')
            .insert({ profilo_id: profiloId, importo: esito.importo, dal: esito.inizio })
            .select('id,importo,attiva,dal')
            .single();
          if (erroreRegola) throw erroreRegola;
          this.obiettiviRicorrenti = this.obiettiviRicorrenti.concat(regola);
          await this.rigeneraObiettiviRicorrenti();
        } else {
          const { data, error } = await db
            .from('obiettivi_venditore')
            .insert({
              profilo_id: profiloId,
              importo: esito.importo,
              tipo: this.obiettivoForm.tipo,
              data_inizio: esito.inizio,
              data_fine: esito.fine
            })
            .select('id,importo,tipo,data_inizio,data_fine,ricorrente_id')
            .single();
          if (error) throw error;
          this.obiettivi = this.obiettivi.concat(data);
        }

        this.obiettivoFormAperto = false;
        this.mostraToast('successo', 'Obiettivo creato');
      } catch (errore) {
        console.warn('Obiettivo non creato:', errore?.message || errore);
        this.obiettivoErroreForm = 'Non sono riuscito a salvare l\'obiettivo. Riprova.';
      } finally {
        this.obiettivoInSalvataggio = false;
      }
    },

    apriModificaObiettivo(ob) {
      this.obiettivoModificaId = ob.id;
      this.obiettivoModificaImporto = String(ob.importo);
      this.obiettivoErroreForm = '';
    },

    chiudiModificaObiettivo() {
      this.obiettivoModificaId = '';
      this.obiettivoModificaImporto = '';
    },

    async salvaModificaObiettivo(ob) {
      if (this.obiettivoInSalvataggio) return;
      const importo = Number(String(this.obiettivoModificaImporto).replace(',', '.'));
      if (!Number.isFinite(importo) || importo <= 0) {
        this.obiettivoErroreForm = 'Scrivi un importo maggiore di zero.';
        return;
      }

      this.obiettivoInSalvataggio = true;
      this.obiettivoErroreForm = '';
      const db = window.supabaseClient;

      try {
        const { error } = await db.from('obiettivi_venditore').update({ importo }).eq('id', ob.id);
        if (error) throw error;
        this.obiettivi = this.obiettivi.map(o => (o.id === ob.id ? { ...o, importo } : o));

        if (ob.ricorrente_id) {
          const { error: erroreRegola } = await db
            .from('obiettivi_ricorrenti').update({ importo }).eq('id', ob.ricorrente_id);
          if (erroreRegola) throw erroreRegola;
          this.obiettiviRicorrenti = this.obiettiviRicorrenti.map(r =>
            (r.id === ob.ricorrente_id ? { ...r, importo } : r)
          );
        }

        this.chiudiModificaObiettivo();
        this.mostraToast('successo', 'Obiettivo aggiornato');
      } catch (errore) {
        console.warn('Obiettivo non aggiornato:', errore?.message || errore);
        this.obiettivoErroreForm = 'Non sono riuscito a salvare la modifica. Riprova.';
      } finally {
        this.obiettivoInSalvataggio = false;
      }
    },

    async eliminaObiettivo(ob) {
      const messaggio = ob.ricorrente_id
        ? `Eliminare l'obiettivo di ${ob.titolo}? La ripetizione mensile resta attiva: il mese prossimo ne nasce uno nuovo.`
        : `Eliminare l'obiettivo di ${ob.titolo}?`;
      if (!(await this.chiediConferma(messaggio, 'Elimina'))) return;

      const { error } = await window.supabaseClient.from('obiettivi_venditore').delete().eq('id', ob.id);
      if (error) {
        console.warn('Obiettivo non eliminato:', error.message);
        this.mostraToast('errore', 'Non sono riuscito a eliminare', 'Riprova tra poco.');
        return;
      }
      this.obiettivi = this.obiettivi.filter(o => o.id !== ob.id);
    },

    async fermaRipetizioneObiettivo(ob) {
      if (!ob.ricorrente_id) return;
      const ok = await this.chiediConferma(
        'Fermare la ripetizione mensile? I mesi già creati restano, da quello prossimo non ne nascono più.',
        'Ferma ripetizione'
      );
      if (!ok) return;

      const { error } = await window.supabaseClient
        .from('obiettivi_ricorrenti').update({ attiva: false }).eq('id', ob.ricorrente_id);
      if (error) {
        console.warn('Ripetizione non fermata:', error.message);
        this.mostraToast('errore', 'Non sono riuscito a fermarla', 'Riprova tra poco.');
        return;
      }
      this.obiettiviRicorrenti = this.obiettiviRicorrenti.map(r =>
        (r.id === ob.ricorrente_id ? { ...r, attiva: false } : r)
      );
    },

    ripetizioneObiettivoAttiva(ob) {
      return Boolean(
        ob.ricorrente_id &&
        this.obiettiviRicorrenti.find(r => r.id === ob.ricorrente_id)?.attiva
      );
    }
  };

  return {
    mixin,
    periodoCalendario,
    nomePeriodo,
    statoObiettivo,
    mesiMancantiRegola,
    validaNuovoObiettivo,
    giorniTra
  };
});
