# Inventario Registra vendita (10/12/2026)

Fonte: `index.html` righe 2355-4600 (view `economia`), `js/app-vendita.js`, `js/app-economia.js`.
Scopo: checklist "nessuna funzione in meno" per il mockup 43 e la costruzione.

## Attenzione: la view e condivisa
- Stessa view `economia` per 3 usi: **vendita nuova**, **modifica vendita** (`venditaInSostituzioneId`, titolo "Modifica vendita", config precaricata da `apriModificaVendita`, fatturazione da `precaricaFatturazioneVendita`) e **incasso** (`modalitaEconomia === 'incasso'`, sezioni Vendita da incassare / Situazione / Pagamenti / Nuovo movimento / Dettagli rata).
- Il restyling tocca SOLO `modalitaEconomia === 'vendita'`. L'incasso resta com'e.
- Entrata anche da scheda cliente (`app-cliente.js` 563, 867, 913, `apriEconomiaDaAzioniCliente`) e da ripristino stato (`app.js` 1339): il passo Cliente puo essere gia scelto.
- Unico test che tocca il markup economia: `test/payment-initial-and-consolidated.test.js` (cerca classi `economy-`/`payment-`). Verificarlo dopo ogni modifica.

## 1. Cliente
- Ricerca (contenteditable, nome/referente/tel/email), lista risultati filtrata
- "Nuovo cliente" senza uscire dalla vendita (`apriNuovoClienteDaVendita`)
- Cliente scelto: nome, referente, tel, email, "Anagrafica pronta", **Cambia cliente**, **Apri anagrafica**

## 2. Cosa stai vendendo
- Prezzo live: canone scontato /mese o /anno, Pacchetto (nome lungo con "Leggi di piu"), Upgrade, Extra, Valore contratto, Totale vendita
- Formula: Start mensile (39 EUR/mese + 150 setup) / Start annuale (468 EUR/anno, setup incluso)
- Servizi extra: upgrade da catalogo (checkbox, `catalogoPrezzi().upgrade`), Pagine extra (0-15, +6/mese), Multilingua (0-5, +2/mese per lingua)
- Durata contratto 1-4 anni (stepper)
- Data inizio (data_attivazione), usata per rinnovi e scadenze
- Dominio e posta: "Il cliente ha gia un dominio?" Si (azzera dominio_it/com/email) / No -> Dominio .it (30/anno, max 10), .com (45/anno, max 10), Email 5 caselle (35/anno, max 10)
- Nome vendita (facoltativo, max 80)
- **Sconto automatico**: scatta da solo con la durata (`SCONTO_PER_ANNI`: 2 anni 5%, 3 anni 10%, 4 anni 15%), si toglie da solo se torni a 1 anno e non l'hai toccato
- **Sconto manuale**: tipo Nessuno / Percentuale / Importo fisso / Prezzo concordato, valore (max 100 se %), durata sconto (Tutto il contratto, Solo 1 anno, Primi N anni, limitata alla durata contratto)
- Pacchetto sicurezza (+100 EUR una tantum, conservazione 12 mesi)

## 3. Costi
- Elenco costi: automatici (da `costiGestioneCliente`, non rimovibili, si ricalcolano a ogni cambio config) + manuali (rimovibili con x)
- Aggiungi costo manuale: descrizione + importo (`aggiungiCostoManualeEconomia`)
- Totale costi

## 4. Ripartizione
- "Chi ha effettuato la vendita?": scelta tra i partecipanti (`impostaVenditoreEconomia`)
- Aggiungi venditore terzo (select, solo se ce ne sono disponibili) e Rimuovi venditore terzo
- Per ogni partecipante: nome, ruolo, quota finale, bottone Imposta/Selezionato venditore
- Bonus vendita +12% Si/No (solo se il venditore e uno e i partecipanti sono 2)
- Referente (admin): Fattura al cliente Tutto / Misto / No; Misto = percentuale fatturata + importo fatturato (legati) + "Non fatturato"
- Collaboratore: Fattura ad Alessandro Tutto / Misto / No; Misto = importo calcolato + non fatturato
- Calcolo per persona: quota base, bonus +12%, quota ceduta al venditore, quota teorica, riduzione no-fattura (%), quote no-fattura collaboratori (admin), quota calcolata, **importo storico** (override manuale della quota, "Modifica / Ripristina auto"), quota finale

## 5. Pagamento (incasso cliente)
- Pagamento unico (incasso iniziale facoltativo) / Rateizzato
- Rateizzato: 2-3 rate, ognuna importo + data prevista (tra oggi e +6 mesi), aggiungi/rimuovi rata (minimo 2), totale rate e differenza col totale vendita (corta / eccesso / ok)
- Unico: importo incassato (se > 0 servono metodo e "ha incassato"), data incasso
- Metodo (Bonifico, Contanti, Carta, PayPal, Assegno), Note, Ha incassato (partecipante)

## 6. Riepilogo gia esistente (riga ~4457)
- "Riepilogo vendita": valore contratto, costi, riduzione no-fattura, **La tua quota**; preview quote per rata
- Bottone finale: "Registra nuova vendita" / "Salva modifiche vendita" / "Salvataggio..." + nota "Le quote vengono salvate come snapshot storico"

## Validazioni da non perdere (`validaVenditaEconomica`, app-economia.js 2110)
cliente scelto, importo > 0, almeno un partecipante, venditore indicato, fatturazione mista admin tra 0 e totale, rate 2-3 con importi > 0 e date entro 6 mesi con somma = totale, pagamento iniziale <= totale con metodo e incassatore.

## Gia nel flusso vecchio, da non dimenticare nel nuovo
- Barra workflow in alto (4 pallini Cliente/Offerta/Ripartizione/Incasso) e box errore con scroll automatico
- "Vai alla vendita" se esiste gia una vendita attiva (`venditaGiaAttivaClienteId`)
- Toast di successo e scorrimento (`scorriEconomiaA`), feedback animato/scontrino consegnati il 02/11 (vedi memoria feedback-vendite-incassi)
- Titolo cambia in "Modifica vendita"
