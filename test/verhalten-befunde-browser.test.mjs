// Weitere Bedien- und Lese-Befunde: jeweils eine fehlerhafte Seite (Befund) und eine richtige (still).
import test, { after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { netzWaechter } from "../src/formular-browser.mjs";
import { verhaltenLesen, verhaltenProben, zaehltHoch } from "../src/verhalten-browser.mjs";
import { verhaltenBefunde } from "../src/verhalten-regeln.mjs";
import { chromium, skip } from "./helfer/browser.mjs";

const browser = chromium ? await chromium.launch() : null;
after(() => browser?.close());

const LISTE = `<ul id="liste"><li>Apfelkuchen</li><li>Birnenmus</li><li>Kiwisalat</li></ul>`;
const SUCHEN = `<input type="search" id="s" placeholder="Rezept suchen">${LISTE}`;
const FILTERN = `s.addEventListener('input',()=>{let n=0;for(const li of liste.children){li.hidden=!li.textContent.toLowerCase().includes(s.value.toLowerCase());if(!li.hidden)n++}`;

// Aufgabenliste mit Filter: nach dem Abhaken des letzten erledigten Eintrags bleibt die Ansicht leer.
const FILTERLISTE = (hinweis) => `<div role="group"><button type="button" data-f="alle" aria-pressed="true">Alle</button><button type="button" data-f="offen" aria-pressed="false">Offen</button><button type="button" data-f="erledigt" aria-pressed="false">Erledigt</button></div><ul id="l"></ul><script>const a=[{t:'Eins',d:false},{t:'Zwei',d:true},{t:'Drei',d:false}];let f='alle';function r(){l.innerHTML='';for(const x of a){if((f==='offen'&&x.d)||(f==='erledigt'&&!x.d))continue;const li=document.createElement('li'),c=document.createElement('input');c.type='checkbox';c.checked=x.d;c.onchange=()=>{x.d=c.checked;r()};li.append(c,x.t);l.append(li)}${hinweis}}for(const b of document.querySelectorAll('[data-f]'))b.onclick=()=>{f=b.dataset.f;r()};r()</script>`;
const SEITEN = {
  enter: `<ul id="l"></ul><div><input id="t" placeholder="Titel"><button type="button" onclick="l.appendChild(document.createElement('li')).textContent=t.value||'x'">Hinzufügen</button></div>`,
  menge_enter: `<label>Menge <input id="q" type="text" inputmode="numeric" value="1"></label><button type="button" onclick="n.textContent='Im Korb: '+q.value">In den Warenkorb</button><p id="n">Im Korb: 0</p>`,
  menge_still: `<label>Menge <input id="q" type="number" value="1"></label><button type="button" onclick="if(Number(q.value)<1)return;n.textContent='Im Korb: '+q.value">In den Warenkorb</button><p id="n">Im Korb: 0</p>`,
  suche: `${SUCHEN}<script>${FILTERN}})</script>`,
  suche_ok: `${SUCHEN}<p id="h" hidden>Nichts gefunden</p><script>${FILTERN};h.hidden=n>0})</script>`,
  alle_leer: `${LISTE}<button onclick="liste.innerHTML=''">Alle löschen</button>`,
  alle_hinweis: `${LISTE}<p id="h" hidden>Noch keine Rezepte. Lege mit „Neu“ los.</p><button onclick="liste.innerHTML='';h.hidden=false">Alle löschen</button>`,
  ohne_echo: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="localStorage.n=n.value">Speichern</button>`,
  klasse_echo: `<style>.ok{color:green}</style><label>Name <input id="n" value="Ada"></label><button type="button" onclick="this.classList.add('ok')">Speichern</button>`,
  pdf_echo: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="window.x=n.value">Als PDF speichern</button>`,
  autosave: `<label>Name <input id="n" value="Ada"></label><p id="m"></p><button type="button" onclick="window.x=1">Speichern</button><script>n.addEventListener('input',()=>{m.textContent='Automatisch gespeichert'})</script>`,
  echo_stumm: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="m.textContent='Erfolgreich gespeichert'">Speichern</button><p id="m"></p>`,
  echo_live: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="m.textContent='Erfolgreich gespeichert'">Speichern</button><p id="m" role="status"></p>`,
  farbe: `<style>input{border:2px solid #999}.err{border-color:red}</style><label>Name <input id="n" value="Ada"></label><button type="button" onclick="n.classList.toggle('err',!n.value)">Speichern</button>`,
  farbe_text: `<style>input{border:2px solid #999}.err{border-color:red}</style><label>Name <input id="n" value="Ada"></label><p id="m" role="status"></p><button type="button" onclick="n.classList.toggle('err',!n.value);m.textContent=n.value?'Gespeichert':'Bitte einen Namen eingeben.'">Speichern</button>`,
  einzel: `<ul><li>Apfelkuchen <button onclick="this.parentElement.remove()">×</button></li><li>Birnenmus <button onclick="this.parentElement.remove()">×</button></li></ul>`,
  einzel_fragt: `<ul><li>Apfelkuchen <button onclick="if(confirm('Wirklich löschen?'))this.parentElement.remove()">×</button></li><li>Birnenmus</li></ul>`,
  einzel_zurueck: `<ul><li>Apfelkuchen <button onclick="this.parentElement.remove();u.hidden=false">×</button></li><li>Birnenmus</li></ul><button id="u" hidden>Rückgängig</button>`,
  einzel_schliessen: `<ul><li>Neu: Dunkelmodus <button aria-label="Hinweis schließen" onclick="this.parentElement.remove()">×</button></li><li>Birnenmus</li></ul>`,
  abgeschnitten: `<style>.reiter{display:flex;gap:8px;overflow:hidden}.reiter button{flex:none;width:160px}</style><div class="reiter"><button>Profil</button><button>Benachrichtigungen</button><button>Sicherheit</button><button>Konto</button></div>`,
  wischbar: `<style>.chips{display:flex;gap:8px;overflow-x:auto}.chips button{flex:none;width:160px}.swiper{overflow:hidden;display:flex}.swiper a{flex:none;width:300px}</style><div class="chips"><button>Eins</button><button>Zwei</button><button>Drei</button><button>Vier</button></div><div class="swiper"><a href="#a">Folie A</a><a href="#b">Folie B</a></div>`,
  ausbruch: `<div style="overflow:hidden;width:200px;height:50px"><button style="position:fixed;right:10px;bottom:10px;width:300px">Neu</button></div><div style="position:relative"><div style="overflow:hidden;width:100px;height:40px"><button style="position:absolute;left:50px;width:120px">Menü</button></div></div>`,
  schalter: `<div><span>Newsletter</span> <label><input type="checkbox" style="display:none"><span style="display:inline-block;width:40px;height:20px;background:#ccc;cursor:pointer"></span></label></div>`,
  schalter_ok: `<label><input type="checkbox" style="position:absolute;opacity:0;width:1px;height:1px"><span style="display:inline-block;width:40px;height:20px;background:#ccc"></span> Newsletter</label><label><input type="checkbox" style="display:none"><span role="switch" tabindex="0">Push</span></label>`,
  gruppe: `<p>Wann?</p><label><input type="radio" name="w" value="a">Montag</label><label><input type="radio" name="w" value="b">Dienstag</label>`,
  gruppe_ok: `<fieldset><legend>Wann?</legend><label><input type="radio" name="w" value="a">Montag</label><label><input type="radio" name="w" value="b">Dienstag</label></fieldset><div role="radiogroup" aria-label="Wie?"><label><input type="radio" name="x" value="a">Bar</label><label><input type="radio" name="x" value="b">Karte</label></div>`,
  anrede: `<h1>Melde dich an</h1><p>Wir senden Ihnen eine Bestätigung.</p><button>Weiter</button>`,
  anrede_ok: `<h1>Melden Sie sich an</h1><p>Sie erhalten eine Bestätigung, sie ist in wenigen Minuten da.</p><ul><li>Rechnung an dich</li></ul>`,
  einzel_zuruecknehmen: `<ul><li>Apfelkuchen <button onclick="this.parentElement.remove();u.hidden=false">×</button></li><li>Birnenmus</li></ul><button id="u" hidden>Zurücknehmen</button>`,
  alle_zuruecknehmen: `${LISTE}<p id="h" hidden>Noch keine Rezepte.</p><button onclick="liste.innerHTML='';h.hidden=false;u.hidden=false">Alle löschen</button><button id="u" hidden>Zurücknehmen</button>`,
  benutzer: `<ul id="l"></ul><form onsubmit="event.preventDefault();l.appendChild(document.createElement('li')).textContent=u.value"><label>E-Mail oder Benutzername <input id="u"></label><button>Speichern</button></form>`,
  suche_karte: `<input type="search" placeholder="Suchen" id="s"><div class="karte">Wähle links einen Eintrag, um Details zu sehen.</div>${LISTE}<script>${FILTERN}})</script>`,
  angemeldet: `<form novalidate onsubmit="event.preventDefault();m.textContent='Sie sind angemeldet.'"><label>E-Mail <input></label><label>Passwort <input type="password"></label><button>Anmelden</button></form><p id="m"></p>`,
  mail_weg: `<form novalidate onsubmit="event.preventDefault();e.parentElement.remove()"><label>E-Mail <input id="e"></label><button>Speichern</button></form>`,
  mail_geleert: `<form novalidate onsubmit="event.preventDefault();e.value=''"><label>E-Mail <input id="e"></label><button>Speichern</button></form>`,
  zeile_kaestchen: `<div><div style="cursor:pointer" onclick="window.x=1">Projekt öffnen</div><input type="checkbox" aria-label="Projekt auswählen"></div>`,
  haken_eigen: `<div><input type="checkbox" aria-label="Fertig" style="position:absolute;opacity:0"><span style="display:inline-block;width:24px;height:24px;border:1px solid;cursor:pointer" onclick="this.previousElementSibling.click()"></span></div>`,
  bestaetigung_geladen: `${LISTE}<button onclick="fetch('/fragment').then(r=>r.text()).then(t=>d.innerHTML=t)">Alle löschen</button><div id="d"></div>`,
  meldung_spaet: `<label>Name <input></label><button type="button" onclick="setTimeout(()=>{if(!this.previousElementSibling.querySelector('input').value)m.textContent='Bitte Namen eingeben.'},700)">Speichern</button><p id="m" role="status"></p>`,
  enter_spaet: `<ul id="l"></ul><form onsubmit="event.preventDefault();const w=t.value;setTimeout(()=>l.appendChild(document.createElement('li')).textContent=w||'x',700)"><input id="t" placeholder="Titel"><button>Hinzufügen</button></form>`,
  erfolg_spaet: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="setTimeout(()=>{m.textContent='Gespeichert'},1500)">Speichern</button><p id="m" role="status"></p>`,
  lazy_modul: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="import('/modul.js')">Speichern</button><p id="m" role="status"></p>`,
  version_kurz: `<label>Name <input value="Ada"></label><button type="button" onclick="import('/leer.js?v=3')">Speichern</button>`,
  version_punkte: `<label>Name <input value="Ada"></label><button type="button" onclick="import('/leer.js?v=1.2.0')">Speichern</button>`,
  auswahl_ok: `<form onsubmit="event.preventDefault();document.getElementById('m').textContent=this.querySelector('select').value==='Arbeit'?'Gespeichert':'Bitte Kategorie wählen'"><label>Name <input></label><label>Kategorie <select required><option value="">Bitte wählen</option><option>Arbeit</option></select></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  separat: `<form onsubmit="event.preventDefault();document.getElementById('m').textContent=this.querySelector('select').value?'Gespeichert':'Bitte Ablage wählen'"><label>Name <input></label><label>Ablage <select required><option value="">Bitte wählen</option><option>Separate Liste</option></select></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  bulk_reiter: `<div role="tablist"><button role="tab" aria-selected="true">Konto</button><button role="tab" aria-selected="false" onclick="document.getElementById('i').innerHTML='<ul><li>Eins</li><li>Zwei</li></ul><button id=w>Alle Notizen löschen</button>';document.getElementById('w').onclick=()=>document.querySelector('#i ul').innerHTML=''">Notizen</button></div><div id="i"><button>Alle Abos löschen</button></div>`,
  grenze: `<form onsubmit="event.preventDefault();document.getElementById('m').textContent='Gespeichert'"><label>Alter <input type="number" min="18" required></label><label>Name <input></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  muster: `<form onsubmit="event.preventDefault()"><label>Name <input></label><label>Code <input required pattern="\\d{5}"></label><button>Speichern</button></form>`,
  pflicht: `<form onsubmit="event.preventDefault();document.getElementById('m').textContent='Gespeichert'"><label>Name <input></label><label>Zahlungsart <select required><option value="">Bitte wählen</option><option>PayPal</option></select></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  fehlt_404: `<label>Name <input value="Ada"></label><button type="button" onclick="import('/nichtda.js').catch(()=>{})">Speichern</button>`,
  endlos: `<label>Name <input value="Ada"></label><button type="button" onclick="while(true){}">Speichern</button>`,
  reiter_kaputt: `<div role="tablist"><button role="tab" aria-selected="true">Start</button><button role="tab" onclick="import('/kaputt.js').catch(()=>{})">Mehr</button></div><p>Inhalt</p>`,
  fehlt_skript: `<label>Name <input value="Ada"></label><button type="button" onclick="import('/kaputt.js').catch(()=>{})">Speichern</button>`,
  klassisch: `<ul><li>Anna</li></ul><form method="post" action="/speichern"><input name="titel" placeholder="Titel"><button>Hinzufügen</button></form>`,
  feld_typ: `<button onclick="f.hidden=false">+ Neu</button><div id="f" hidden><input id="n" placeholder="Name"><input id="e" placeholder="E-Mail"><button onclick="window.x=1">Speichern</button></div>`,
  knopf_echo: `<label>Name <input id="n" value="Ada"></label><button type="button" onclick="this.textContent='Gespeichert ✓'">Speichern</button>`,
  fortschritt: `<form onsubmit="event.preventDefault();b.disabled=true;b.textContent='Wird gesendet …'"><input id="t" placeholder="Titel"><button id="b">Speichern</button></form>`,
  reiter_inhalt: `<div role="tablist"><button role="tab" aria-selected="true">Eins</button><button role="tab" aria-selected="false" onclick="a.hidden=true;b.hidden=false">Zwei</button></div><div id="a">Text</div><div id="b" hidden><label><input type="checkbox" style="display:none"><span style="display:inline-block;width:40px;height:20px;background:#ccc"></span></label> Push</div>`,
  reiter_divs: `<style>.tabs{display:flex;overflow:hidden}.tab{white-space:nowrap;padding:12px 14px;cursor:pointer}</style><div class="tabs"><div class="tab">Profil</div><div class="tab">Benachrichtigungen</div><div class="tab">Sicherheit</div><div class="tab">Datenschutz & Konto</div></div>`,
  anrede_spaet: `<p>Melde dich einfach an.</p><form onsubmit="event.preventDefault();m.textContent='Ihre Anmeldung ist eingegangen.'"><input placeholder="Name"><button>Anmelden</button></form><p id="m" role="status"></p>`,
  notizen: `<ul><li>Anna</li><li>Bert</li></ul><div id="d"></div><template id="v"><div role="tablist"><button role="tab" data-t="k">Kontakt</button><button role="tab" data-t="n">Notizen</button></div></template><script>const notiz={t:''};function zeig(tab){d.replaceChildren(v.content.cloneNode(true));const f=document.createElement(tab==='n'?'textarea':'p');if(tab==='n')f.value=notiz.t;else f.textContent='Daten';d.append(f);for(const b of d.querySelectorAll('[role=tab]'))b.onclick=()=>zeig(b.dataset.t);}document.querySelector('ul').onclick=()=>zeig('k');</script>`,
  reiter_scroll: `<style>.t{display:flex;overflow:hidden}.t div{white-space:nowrap;padding:12px 14px;cursor:pointer}</style><div class="t"><div data-tab="a" class="active">Profil</div><div data-tab="b">Benachrichtigungen</div><div data-tab="c">Sicherheit</div><div data-tab="d">Datenschutz & Konto</div></div>`,
  reiter_doppelt: `<div><div style="cursor:pointer">Anna</div><div style="cursor:pointer">Bert</div></div><div role="tablist"><button role="tab" aria-selected="true">Eins</button><button role="tab" onclick="document.body.appendChild(document.createElement('div')).appendChild(document.createElement('div')).appendChild(document.createElement('div')).textContent='x'">Zwei</button></div>`,
  schublade: `<style>.d{position:fixed;top:0;right:0;bottom:0;width:460px;background:#fff;transform:translateX(100%);visibility:hidden}.d.auf{transform:none;visibility:visible}.n{position:fixed;left:0;top:0;width:200px;height:100%;transform:translateX(-100%)}</style><nav class="n"><a href="#">Menüpunkt</a></nav><button aria-label="Warenkorb öffnen" onclick="d.classList.add('auf')">Korb</button><button>In den Warenkorb</button><aside class="d" id="d"><button aria-label="Warenkorb schließen">×</button><h2>Warenkorb</h2><div></div><p>Summe 0,00 €</p><button>Zur Kasse</button></aside>`,
  schublade_laedt: `<style>.d{position:fixed;inset:0;background:#fff;display:none}.d.auf{display:block}</style><button aria-label="Warenkorb öffnen" onclick="d.classList.add('auf');fetch('/api/korb').then(r=>r.text()).then(t=>k.textContent=t)">Korb</button><aside class="d" id="d"><button aria-label="Warenkorb schließen">×</button><h2>Warenkorb</h2><div id="k"></div><p>Summe 0,00 €</p></aside>`,
  doppel_nummer: `<form onsubmit="event.preventDefault();window.n=(window.n||0)+1;document.getElementById('m').textContent='Vielen Dank! Ihre Anmeldung Nr. '+n+' ist eingegangen.'"><label>Name <input></label><button>Anmelden</button></form><p id="m" role="status"></p>`,
  doppel_spaet: `<form onsubmit="event.preventDefault();setTimeout(()=>{window.l=(window.l||[]);l.push(1);document.getElementById('m').textContent='Buchungsnummer '+(1000+l.length)+': bestätigt.'},900)"><label>Name <input></label><button>Termin buchen</button></form><p id="m" role="status"></p>`,
  doppel_gesperrt: `<form onsubmit="event.preventDefault();this.querySelector('button').disabled=true;window.n=(window.n||0)+1;document.getElementById('m').textContent='Anmeldung Nr. '+n+' ist eingegangen.'"><label>Name <input></label><button>Anmelden</button></form><p id="m" role="status"></p>`,
  doppel_uhrzeit: `<form onsubmit="event.preventDefault();window.n=(window.n||0)+1;document.getElementById('m').textContent='Gespeichert um 12:0'+n+' Uhr.'"><label>Name <input></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  filter_abhaken: FILTERLISTE(""),
  filter_abhaken_ok: FILTERLISTE("if(!l.children.length)l.innerHTML='<li>Keine Aufgaben in dieser Ansicht.</li>';"),
  nur_dialog: `<form novalidate onsubmit="event.preventDefault();if(!n.value||!e.value){alert('Bitte alle Felder ausfüllen.');return}m.textContent='Gespeichert'"><label>Name <input id="n"></label><label>E-Mail <input id="e" type="email"></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  dialog_nennt: `<form novalidate onsubmit="event.preventDefault();if(!n.value){alert('Bitte den Namen ausfüllen.');return}m.textContent='Gespeichert'"><label>Name <input id="n"></label><label>E-Mail <input id="e" type="email"></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  dialog_markiert: `<form novalidate onsubmit="event.preventDefault();if(!n.value){n.setAttribute('aria-invalid','true');alert('Bitte alle Felder ausfüllen.');return}m.textContent='Gespeichert'"><label>Name <input id="n"></label><label>E-Mail <input id="e" type="email"></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  telefon_code: `<form novalidate onsubmit="event.preventDefault();m.textContent=!t.value||/^[+\\d ]+$/.test(t.value)?'Gespeichert':'Fehler ERR_PHN_17'"><label>Name <input></label><label>Telefon <input id="t" type="tel"></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  telefon_ok: `<form novalidate onsubmit="event.preventDefault();m.textContent=!t.value||/^[+\\d ]+$/.test(t.value)?'Gespeichert':'Bitte eine Telefonnummer eingeben.'"><label>Name <input></label><label>Telefon <input id="t" type="tel"></label><button>Speichern</button></form><p id="m" role="status"></p>`,
  schublade_mobil: `<meta name="viewport" content="width=device-width, initial-scale=1"><table style="width:560px"><tr><td>Technische Daten</td></tr></table><style>.d{position:fixed;top:0;right:0;bottom:0;width:460px;background:#fff;transform:translateX(100%);visibility:hidden}.d.auf{transform:none;visibility:visible}.d button{display:block;margin:0 20px 12px}.d .f{width:420px}</style><button aria-label="Warenkorb öffnen" onclick="d.classList.add('auf')">Korb</button><aside class="d" id="d"><button aria-label="Warenkorb schließen">×</button><h2>Warenkorb</h2><button class="f">Zur Kasse</button></aside>`,
  datum_rechnung: `<ul id="l"></ul><h1>Buchhaltung</h1><form onsubmit="event.preventDefault();l.appendChild(document.createElement('li')).textContent=f.value+' '+d.value"><label>Firma <input id="f"></label><label>Rechnungsdatum <input id="d" type="date"></label><button>Buchen</button></form>`,
  datum_kasse: `<ul id="l"></ul><form onsubmit="event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value+' '+b.value"><label>Datum <input id="d" type="date"></label><label>Betrag <input id="b" inputmode="decimal"></label><button>Buchen</button></form>`,
  datum_abholung: `<ul id="l"></ul><form onsubmit="event.preventDefault();l.appendChild(document.createElement('li')).textContent=n.value+' '+d.value"><label>Name <input id="n"></label><label>Abholdatum <input id="d" type="date"></label><button>Speichern</button></form>`,
  doppel_statistik: `<ul id="l"></ul><form onsubmit="event.preventDefault();if(this.dataset.s)return;this.dataset.s=1;l.appendChild(document.createElement('li')).textContent=n.value"><label>Name <input id="n"></label><button onclick="fetch('/statistik',{method:'POST',body:JSON.stringify({klick:'speichern'})})">Speichern</button></form>`,
  doppel_zaehlung: `<input id="t" placeholder="Titel"><button onclick="fetch('/analytics',{method:'POST'});if(this.dataset.s)return;this.dataset.s=1;fetch('/speichern',{method:'POST',body:t.value})">Speichern</button>`,
  dialog_anmelden: `<form novalidate onsubmit="event.preventDefault();alert('Bitte melden Sie sich an.')"><label>Name <input></label><label>E-Mail <input type="email"></label><button>Speichern</button></form>`,
  dialog_korb: `<form novalidate onsubmit="event.preventDefault();alert('Dein Warenkorb ist leer.')"><label>Name <input></label><label>E-Mail <input type="email"></label><button>Speichern</button></form>`,
  telefon_still: `<ul id="l"></ul><form onsubmit="event.preventDefault();l.appendChild(document.createElement('li')).textContent=n.value+' '+t.value"><label>Name <input id="n"></label><label>Telefon <input id="t" type="tel"></label><button>Speichern</button></form>`,
  gruppe_verweis: `<p id="q">Wann?</p><fieldset aria-labelledby="q"><label><input type="radio" name="w" value="a">Montag</label><label><input type="radio" name="w" value="b">Dienstag</label></fieldset><fieldset aria-label="Wie?"><label><input type="radio" name="x" value="a">Bar</label><label><input type="radio" name="x" value="b">Karte</label></fieldset>`,
  anrede_fuss: `<h1>Melde dich an</h1><button>Weiter</button><footer><p>Ihre Daten bleiben bei uns.</p></footer>`,
  anrede_recht: `<h1>Melde dich an</h1><p>Ihre Rechte stehen in der Datenschutzerklärung.</p><button>Weiter</button>`,
  filter_haengt: `<div><button type="button" data-f="offen">Offen</button><button type="button" data-f="erledigt">Erledigt</button><button type="button" onclick="const bis=Date.now()+30000;while(Date.now()<bis){}">Archiv</button></div><ul id="l"><li>Eins</li><li>Zwei</li></ul><script>for(const b of document.querySelectorAll('[data-f]'))b.onclick=()=>{l.innerHTML=''}</script>`,
  datum_reparatur: "<ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=k.value+' '+w.value\"><h2>Reparatur</h2><label>Kaufdatum <input id=\"k\" type=\"date\"></label><label>Wunschtermin <input id=\"w\" type=\"date\"></label><button>Termin buchen</button></form>",
  datum_feldname: "<ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value\"><h2>Tisch reservieren</h2><label>Datum <input id=\"d\" type=\"date\" name=\"buchungsdatum\"></label><button>Reservieren</button></form>",
  datum_stunden: "<h1>Zeiterfassung</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value+' '+s.value\"><label>Datum <input id=\"d\" type=\"date\"></label><label>Stunden <input id=\"s\" type=\"number\"></label><button>Stunden buchen</button></form>",
  datum_pflanzen: "<h1>Meine Zimmerpflanzen</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=p.value+' '+d.value\"><label>Pflanze <input id=\"p\"></label><label>Gegossen am <input id=\"d\" type=\"date\"></label><button>Speichern</button></form>",
  datum_zahnarzt: "<ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value\"><label>Letzter Zahnarzttermin <input id=\"d\" type=\"date\"></label><button>Speichern</button></form>",
  datum_wareneingang: "<h1>Wareneingang erfassen</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=n.value+' '+d.value\"><label>Lieferant <input id=\"n\"></label><label>Lieferdatum <input id=\"d\" type=\"date\"></label><button>Speichern</button></form>",
  dialog_ablehnung: "<form novalidate onsubmit=\"event.preventDefault();if(!e.value.includes('@')){alert('Nicht gespeichert – bitte prüfe deine Eingaben.');return}m.textContent='Gespeichert'\"><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form><p id=\"m\" role=\"status\"></p>",
  dialog_erneut: "<form novalidate onsubmit=\"event.preventDefault();if(!n.value||!e.value){alert('Bitte fülle alle Felder aus und versuche es erneut.');return}m.textContent='Gespeichert'\"><label>Name <input id=\"n\"></label><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form><p id=\"m\" role=\"status\"></p>",
  dialog_trage: "<form novalidate onsubmit=\"event.preventDefault();if(!n.value||!e.value){alert('Bitte trage alle Felder ein.');return}m.textContent='Gespeichert'\"><label>Name <input id=\"n\"></label><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form><p id=\"m\" role=\"status\"></p>",
  dialog_nichtgespeichert: "<form novalidate onsubmit=\"event.preventDefault();if(!n.value||!e.value){alert('Nicht gespeichert: Bitte alle Felder ausfüllen.');return}m.textContent='Gespeichert'\"><label>Name <input id=\"n\"></label><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form><p id=\"m\" role=\"status\"></p>",
  doppel_autosave: "<label>Name <input id=\"n\" onchange=\"fetch('/api/profil',{method:'PUT',body:this.value})\"></label><button onclick=\"this.disabled=true;fetch('/api/profil',{method:'PUT',body:n.value})\">Speichern</button>",
  doppel_vorschau: "<label>Name <input oninput=\"a.textContent=this.value;b.textContent=this.value\"></label><div><div><strong id=\"a\"></strong></div></div><div><div><strong id=\"b\"></strong></div></div><button onclick=\"this.disabled=true\">Einladen</button>",
  doppel_zeitstempel: "<input id=\"t\" placeholder=\"Titel\"><button onclick=\"fetch('/api/notizen',{method:'POST',body:JSON.stringify({titel:t.value,erstellt:new Date().toISOString()})})\">Speichern</button>",
  doppel_fremd: "<input id=\"t\" placeholder=\"Titel\"><button onclick=\"fetch('https://api.beispiel.invalid/rest/v1/todos',{method:'POST',body:JSON.stringify({title:t.value})})\">Speichern</button>",
  doppel_werte: "<label>Gewicht <input id=\"g\" type=\"number\"></label><button onclick=\"fetch('/api/metrics',{method:'POST',body:g.value})\">Speichern</button>",
  positionen: "<label>Kunde <input></label><table><tbody id=\"tb\"></tbody></table><button type=\"button\" onclick=\"tb.insertAdjacentHTML('beforeend','<tr><td><input aria-label=Beschreibung></td><td><input type=number value=1></td></tr>')\">Position hinzufügen</button>",
  langsam_neu: "<script src=\"/traege.js\"></script><button onclick=\"f.hidden=false\">+ Neu</button><button>Neuigkeiten</button><button>Bearbeiten</button><button>Neu laden</button><div id=\"f\" hidden><input placeholder=\"Titel\"><button onclick=\"window.x=1\">Speichern</button></div>",
  datum_rechnung: "<h1>Neue Rechnung</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=r.value+' '+d.value\"><label>Rechnungsdatum <input id=\"r\" type=\"date\"></label><label>Lieferdatum <input id=\"d\" type=\"date\"></label><button>Speichern</button></form>",
  datum_reisekosten: "<h1>Reisekostenabrechnung</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=z.value+' '+d.value\"><label>Ziel <input id=\"z\"></label><label>Abreise <input id=\"d\" type=\"date\"></label><button>Speichern</button></form>",
  datum_fahrtzeit: "<h1>Zeiterfassung</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value\"><label>Datum <input id=\"d\" type=\"date\"></label><button>Fahrtzeit buchen</button></form>",
  datum_lastminute: "<h1>Last-Minute-Angebote buchen</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value\"><label>Anreise <input id=\"d\" type=\"date\"></label><button>Jetzt buchen</button></form>",
  datum_vorverkauf: "<h2>Konzert</h2><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=d.value\"><label>Vorverkaufstermin <input id=\"d\" type=\"date\"></label><button>Termin buchen</button></form>",
  datum_anreise: "<h1>Zimmer buchen</h1><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();if(b.value<=a.value){alert('Die Abreise muss nach der Anreise liegen.');return}l.appendChild(document.createElement('li')).textContent=a.value+' '+b.value\"><label>Anreise <input id=\"a\" type=\"date\"></label><label>Abreise <input id=\"b\" type=\"date\"></label><button>Zimmer buchen</button></form>",
  zeile_email: "<div><label>Name <input></label><ul id=\"u\"></ul><button type=\"button\" onclick=\"u.insertAdjacentHTML('beforeend','<li><input type=email aria-label=E-Mail></li>')\">E-Mail hinzufügen</button></div>",
  zeile_auswahl: "<div><label>Kunde <input></label><table><tbody id=\"tb\"></tbody></table><button type=\"button\" onclick=\"tb.insertAdjacentHTML('beforeend','<tr><td><select><option>Stück</option><option>Stunde</option></select></td><td><input type=number aria-label=Menge></td><td><input type=number aria-label=Preis></td></tr>')\">Position hinzufügen</button></div>",
  karte_formular: "<div class=\"card\"><form onsubmit=\"event.preventDefault();const v=t.value;setTimeout(()=>{l.insertAdjacentHTML('beforeend','<div class=card>'+v+'</div>');t.value=''},300)\"><input id=\"t\" placeholder=\"Titel\"><button>Speichern</button></form></div><div id=\"l\"></div>",
  dialog_angemeldet: "<form novalidate onsubmit=\"event.preventDefault();alert('Du musst angemeldet sein, um das zu speichern.')\"><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form>",
  dialog_unsuccessful: "<form novalidate onsubmit=\"event.preventDefault();alert('Submission unsuccessful.')\"><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form>",
  dialog_cannot: "<form novalidate onsubmit=\"event.preventDefault();alert('Your changes cannot be saved.')\"><label>E-Mail <input id=\"e\" type=\"email\"></label><button>Speichern</button></form>",
  mengen_liste: "<ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();const li=document.createElement('li');li.innerHTML='<span></span> <input type=number value=1> <select><option>Stück</option></select>';li.firstChild.textContent=n.value;l.appendChild(li)\"><label>Artikel <input id=\"n\"></label><button>Hinzufügen</button></form>",
  hinter_plus: "<button type=\"button\" onclick=\"d.hidden=false\">+ Neu</button><div id=\"d\" hidden><ul id=\"l\"></ul><form onsubmit=\"event.preventDefault();l.appendChild(document.createElement('li')).textContent=t.value\"><input id=\"t\" placeholder=\"Titel\"><button>Speichern</button></form></div>",
  schublade_ok: `<style>.d{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);background:#fff;transform:translateX(100%);visibility:hidden}.d.auf{transform:none;visibility:visible}.n{position:fixed;left:0;top:0;width:200px;height:100%;transform:translateX(-100%)}</style><nav class="n"><a href="#">Menüpunkt</a></nav><button aria-label="Warenkorb öffnen" onclick="d.classList.add('auf')">Korb</button><button>In den Warenkorb</button><aside class="d" id="d"><button aria-label="Warenkorb schließen">×</button><h2>Warenkorb</h2><div></div><p>Dein Warenkorb ist leer.</p><p>Summe 0,00 €</p><button>Zur Kasse</button></aside>`,
};

const srv = chromium ? http.createServer((q, s) => {
  if (q.url.startsWith("/leer.js")) { s.writeHead(200, { "content-type": "text/javascript" }); return s.end("// nichts"); }
  if (q.url === "/kaputt.js") return q.socket.destroy();
  if (q.url === "/traege.js") return setTimeout(() => { s.writeHead(200, { "content-type": "text/javascript" }); s.end("// spät"); }, 1500);
  if (q.url === "/modul.js") { s.writeHead(200, { "content-type": "text/javascript" }); return s.end("document.getElementById('m').textContent='Gespeichert'"); }
  if (q.url === "/fragment") { s.writeHead(200, { "content-type": "text/html" }); return s.end("Wirklich alle löschen? <button>Ja, alle löschen</button>"); }
  const html = SEITEN[decodeURIComponent(q.url.slice(1).split("?")[0])];
  if (html === undefined) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  s.end(`<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><body style="margin:8px">${html}</body></html>`);
}) : null;
if (srv) await new Promise((r) => srv.listen(0, "127.0.0.1", r));
after(() => srv?.close());

const oeffner = (name, geraet = {}) => {
  const url = `http://befunde.localhost:${srv.address().port}/${name}`;
  const f = async () => {
    const k = await browser.newContext({ viewport: { width: 390, height: 700 }, serviceWorkers: "block", ...geraet });
    const waechter = await netzWaechter(k), page = await k.newPage();
    await page.goto(url);
    return { page, waechter, schliessen: () => k.close() };
  };
  return { f, url };
};
async function lesen(name) {
  const { f } = oeffner(name), s = await f();
  try { return verhaltenBefunde({ lesen: await verhaltenLesen(s.page) }).befunde; } finally { await s.schliessen(); }
}
async function proben(name) {
  const { f, url } = oeffner(name);
  return verhaltenProben(f, url, { gesamtMs: 45000, probeMs: 8000 });
}
const befunde = async (name, art) => verhaltenBefunde({ proben: await proben(name) }).befunde.filter((b) => b.art === art);
const nur = (liste, art) => liste.filter((b) => b.art === art);
const T = { skip, timeout: 180000 };

test("Enter: Feld und Schaltfläche werden richtig benannt, Mengenfelder brauchen kein Enter", T, async () => {
  const [b] = await befunde("enter", "verhalten-enter");
  assert.match(b?.text ?? "", /Feld „Titel“.*„Hinzufügen“ schon/);
  assert.deepEqual(await befunde("menge_enter", "verhalten-enter"), []);
});

test("Negative Menge, die still verworfen wird, ist ein Befund", T, async () => {
  const [b] = await befunde("menge_still", "verhalten-ungueltige-menge");
  assert.match(b?.text ?? "", /ohne Meldung/);
});

test("Suche ohne Treffer: ohne Hinweis ein Befund, mit Hinweis still", T, async () => {
  assert.equal((await befunde("suche", "verhalten-suche-leer")).length, 1);
  assert.deepEqual(await befunde("suche_ok", "verhalten-suche-leer"), []);
});

test("Nach „Alle löschen“: leere Liste ohne Hinweis ist ein Befund, mit Hinweis still", T, async () => {
  assert.equal((await befunde("alle_leer", "verhalten-liste-leer")).length, 1);
  assert.deepEqual(await befunde("alle_hinweis", "verhalten-liste-leer"), []);
});

test("Speichern ohne jede sichtbare Wirkung ist ein Befund; Klassenwechsel, PDF und Autosave nicht", T, async () => {
  assert.equal((await befunde("ohne_echo", "verhalten-erfolg-fehlt")).length, 1);
  for (const s of ["klasse_echo", "pdf_echo", "autosave"]) assert.deepEqual(await befunde(s, "verhalten-erfolg-fehlt"), [], s);
});

test("Fortschritt und Knopfbeschriftung gelten nicht als stumme Bestätigung", T, async () => {
  for (const s of ["knopf_echo", "fortschritt"]) {
    const b = verhaltenBefunde({ proben: await proben(s) }).befunde;
    assert.deepEqual(b.filter((x) => /erfolg/.test(x.art)), [], s);
  }
});

test("Auch hinter Reitern wird gelesen", T, async () => {
  const [b] = await befunde("reiter_inhalt", "verhalten-schalter-versteckt");
  assert.match(b?.text ?? "", /Schalter/);
});

test("Abgeschnittene Reiter aus nackten divs werden gefunden", T, async () => {
  const [b] = nur(await lesen("reiter_divs"), "verhalten-abgeschnitten");
  assert.match(b?.text ?? "", /Datenschutz/);
});

async function lesenRoh(name) {
  const { f } = oeffner(name), s = await f();
  try { return await verhaltenLesen(s.page); } finally { await s.schliessen(); }
}

test("Gemischte Anrede auch in Meldungen, die erst beim Bedienen erscheinen", T, async () => {
  const b = nur(verhaltenBefunde({ lesen: await lesenRoh("anrede_spaet"), proben: await proben("anrede_spaet") }).befunde, "verhalten-anrede-gemischt");
  assert.equal(b.length, 1);
});

test("Verlorene Eingabe auch in Reitern, die erst nach Auswahl eines Eintrags erscheinen", T, async () => {
  const b = verhaltenBefunde({ proben: await proben("notizen") }).befunde.filter((x) => x.art === "verhalten-eingabe-verloren");
  assert.equal(b.length, 1);
});

test("Lesen hinter Reitern erfindet nichts: kein Verschieben der Leiste, nichts doppelt", T, async () => {
  const beide = async (s) => verhaltenBefunde({ lesen: await lesenRoh(s), proben: await proben(s) }).befunde;
  const [ab] = nur(await beide("reiter_scroll"), "verhalten-abgeschnitten");
  assert.doesNotMatch(ab?.text ?? "", /Benachrichtigungen|Profil/);
  const [t] = nur(await beide("reiter_doppelt"), "verhalten-tastatur");
  assert.match(t?.text ?? "", /^2 anklickbare/);
});

test("Geöffnete Seitenleiste: Schließen außerhalb des Bildschirms und leerer Warenkorb ohne Hinweis", T, async () => {
  const b = verhaltenBefunde({ proben: await proben("schublade") }).befunde;
  assert.match(nur(b, "verhalten-abgeschnitten")[0]?.text ?? "", /Warenkorb schließen/);
  assert.match(nur(b, "verhalten-liste-leer")[0]?.text ?? "", /Warenkorb/);
  const ok = verhaltenBefunde({ proben: await proben("schublade_ok") }).befunde;
  assert.deepEqual(ok.filter((x) => /abgeschnitten|liste-leer/.test(x.art)), []);
  // Was der Server erst noch liefern müsste (zurückgehalten), ist kein leerer Warenkorb.
  assert.deepEqual(verhaltenBefunde({ proben: await proben("schublade_laedt") }).befunde.filter((x) => x.art === "verhalten-liste-leer"), []);
});

test("Bestätigung ohne Live-Bereich wird gemeldet, mit role=status nicht", T, async () => {
  assert.equal((await befunde("echo_stumm", "verhalten-erfolg-stumm")).length, 1);
  assert.deepEqual(await befunde("echo_live", "verhalten-erfolg-stumm"), []);
});

test("Fehler nur als Farbe ist ein Befund, mit Text daneben nicht", T, async () => {
  const [b] = await befunde("farbe", "verhalten-nur-farbe");
  assert.match(b?.text ?? "", /Name/);
  assert.deepEqual(await befunde("farbe_text", "verhalten-nur-farbe"), []);
});

test("Einzel-Löschen ohne Rückfrage ist ein Befund; mit Rückfrage, Rückgängig oder Schließen nicht", T, async () => {
  assert.equal((await befunde("einzel", "verhalten-einzel-loeschen")).length, 1);
  for (const s of ["einzel_fragt", "einzel_zurueck", "einzel_schliessen"]) assert.deepEqual(await befunde(s, "verhalten-einzel-loeschen"), [], s);
});

test("Abgeschnittene Knöpfe werden gefunden; wischbare Leisten, Karussells und Ausbrüche nicht", T, async () => {
  const [b] = nur(await lesen("abgeschnitten"), "verhalten-abgeschnitten");
  assert.match(b?.text ?? "", /„Sicherheit“/);
  assert.match(b?.text ?? "", /„Konto“/);
  assert.deepEqual(nur(await lesen("wischbar"), "verhalten-abgeschnitten"), []);
  assert.deepEqual(nur(await lesen("ausbruch"), "verhalten-abgeschnitten"), []);
});

test("Mit display:none versteckter Schalter ist nicht per Tastatur bedienbar", T, async () => {
  const [b] = nur(await lesen("schalter"), "verhalten-schalter-versteckt");
  assert.match(b?.text ?? "", /Newsletter/);
  assert.deepEqual(nur(await lesen("schalter_ok"), "verhalten-schalter-versteckt"), []);
});

test("Auswahlgruppe ohne Gruppennamen wird gemeldet, mit fieldset oder radiogroup nicht", T, async () => {
  assert.equal(nur(await lesen("gruppe"), "verhalten-gruppe-ohne-namen").length, 1);
  assert.deepEqual(nur(await lesen("gruppe_ok"), "verhalten-gruppe-ohne-namen"), []);
});

test("Gemischte Anrede wird gemeldet, durchgehendes „Sie“ und Nutzertexte nicht", T, async () => {
  assert.equal(nur(await lesen("anrede"), "verhalten-anrede-gemischt").length, 1);
  assert.deepEqual(nur(await lesen("anrede_ok"), "verhalten-anrede-gemischt"), []);
});

test("Rückgängig heißt auch „Zurücknehmen“", T, async () => {
  assert.deepEqual(await befunde("einzel_zuruecknehmen", "verhalten-einzel-loeschen"), []);
  assert.deepEqual(await befunde("alle_zuruecknehmen", "verhalten-alles-loeschen"), []);
});

test("„E-Mail oder Benutzername“ ist kein E-Mail-Feld", T, async () => {
  assert.deepEqual(await befunde("benutzer", "verhalten-ungueltige-mail"), []);
});

test("Eine Detailkarte zählt nicht als Listeneintrag der Suche", T, async () => {
  assert.equal((await befunde("suche_karte", "verhalten-suche-leer")).length, 1);
});

test("„Sie sind angemeldet“ ist eine Erfolgsmeldung", T, async () => {
  assert.equal((await befunde("angemeldet", "verhalten-ungueltige-mail")).length, 1);
});

test("Ein verschwundenes oder geleertes Feld allein beweist keine Annahme, und nichts hängt", T, async () => {
  for (const seite of ["mail_weg", "mail_geleert"]) {
    const p = await proben(seite);
    assert.deepEqual(verhaltenBefunde({ proben: p }).befunde.filter((b) => b.art === "verhalten-ungueltige-mail"), [], seite);
    const grund = p.nichtMoeglich.find((x) => x.pruefung === "ungueltige-mail")?.grund ?? p.proben.find((x) => x.pruefung === "ungueltige-mail")?.grund ?? "";
    assert.match(grund, /Feld/, `${seite}: ${grund}`);
  }
});

test("Klickbare Zeile neben einem Kästchen ohne Tastaturweg wird gemeldet, ein eigener Haken nicht", T, async () => {
  assert.match(nur(await lesen("zeile_kaestchen"), "verhalten-tastatur")[0]?.text ?? "", /Projekt öffnen/);
  assert.deepEqual(nur(await lesen("haken_eigen"), "verhalten-tastatur"), []);
});

test("Eine nachgeladene Rückfrage ist kein „löscht ohne Rückfrage“", T, async () => {
  const p = await proben("bestaetigung_geladen");
  assert.deepEqual(verhaltenBefunde({ proben: p }).befunde.filter((b) => b.art === "verhalten-alles-loeschen"), []);
  assert.match(p.nichtMoeglich.concat(p.proben).find((x) => x.pruefung === "alles-loeschen")?.grund ?? "", /abgerufen/);
});

test("Verzögerte Rückmeldungen zählen: leere Eingabe, Enter und Erfolg", T, async () => {
  assert.deepEqual(await befunde("meldung_spaet", "verhalten-leer-absenden"), []);
  assert.deepEqual(await befunde("enter_spaet", "verhalten-enter"), []);
  assert.deepEqual(await befunde("erfolg_spaet", "verhalten-erfolg-fehlt"), []);
});

test("Nachgeladene Module laufen während der Probe auch auf *.localhost", T, async () => {
  assert.deepEqual(await befunde("lazy_modul", "verhalten-erfolg-fehlt"), []);
});

test("Kurze und gepunktete Versionsangaben gelten: der stumme Speichern-Knopf wird gefunden", T, async () => {
  assert.equal((await befunde("version_kurz", "verhalten-erfolg-fehlt")).length, 1);
  assert.equal((await befunde("version_punkte", "verhalten-erfolg-fehlt")).length, 1);
});

test("Eine fehlende Programmdatei (404) führt nicht zu einem Befund", T, async () => {
  const p = await proben("fehlt_404");
  assert.deepEqual(verhaltenBefunde({ proben: p }).befunde.filter((b) => b.art === "verhalten-erfolg-fehlt"), []);
  assert.ok(p.proben.some((x) => /Programmdatei/.test(x.grund ?? "")));
});

test("Auch hinter Reitern zählt nichts, wenn eine Programmdatei nicht lädt", T, async () => {
  const p = await proben("reiter_kaputt");
  assert.equal(p.dahinter, undefined);
  assert.ok(p.nichtMoeglich.some((x) => x.pruefung === "reiter-lesen" && /Programmdatei/.test(x.grund)));
});

test("Eine gewöhnliche Pflichtauswahl wird getroffen, das Speichern also geprüft", T, async () => {
  const p = await proben("auswahl_ok");
  assert.equal(p.proben.find((x) => x.pruefung === "erfolg-ungesehen")?.status, "ok");
});

test("„Separate Liste“ gilt nicht als SEPA und wird gewählt", T, async () => {
  const p = await proben("separat");
  assert.equal(p.proben.find((x) => x.pruefung === "erfolg-ungesehen")?.status, "ok");
});

test("Ein gesperrtes Massenlöschen vorne hält die Suche hinter Reitern nicht auf", T, async () => {
  const p = await proben("bulk_reiter");
  assert.equal(p.proben.find((x) => x.pruefung === "alles-loeschen")?.status, "befund");
});

test("Zahlen werden innerhalb von min und max gefüllt", T, async () => {
  const p = await proben("grenze");
  assert.equal(p.proben.find((x) => x.pruefung === "erfolg-ungesehen")?.status, "ok");
});

test("Passt ein Wert nicht zum Muster, heißt der Grund nicht „leer“", T, async () => {
  const p = await proben("muster");
  assert.match(p.proben.find((x) => x.pruefung === "erfolg-ungesehen")?.grund ?? "", /Vorgabe/);
});

test("Bleibt ein Pflichtfeld leer, wird nichts über das Speichern behauptet", T, async () => {
  const p = await proben("pflicht");
  assert.deepEqual(verhaltenBefunde({ proben: p }).befunde.filter((b) => b.art === "verhalten-erfolg-fehlt"), []);
  assert.ok(p.proben.some((x) => x.pruefung === "erfolg-ungesehen" && /Pflichtfeld/.test(x.grund ?? "")));
});

test("Eine Seite in der Endlosschleife hält die Prüfung nicht auf", T, async () => {
  const { f, url } = oeffner("endlos"), start = Date.now();
  let zeit;
  const r = await Promise.race([
    verhaltenProben(f, url, { gesamtMs: 20000, probeMs: 4000 }),
    new Promise((x) => { zeit = setTimeout(x, 90000, "hängt"); }),
  ]).finally(() => clearTimeout(zeit));
  assert.notEqual(r, "hängt", `nach ${Date.now() - start} ms noch nicht zurück`);
});

test("Lädt eine Programmdatei nicht, wird nichts behauptet", T, async () => {
  const p = await proben("fehlt_skript");
  assert.deepEqual(verhaltenBefunde({ proben: p }).befunde.filter((b) => b.art === "verhalten-erfolg-fehlt"), []);
  assert.ok(p.proben.some((x) => /Programmdatei/.test(x.grund ?? "")), JSON.stringify(p.proben.map((x) => [x.pruefung, x.status, x.grund])));
});

test("Ein klassisches Formular (ganzer Seitenwechsel) lässt die Proben nicht hängen", T, async () => {
  const p = await proben("klassisch");
  const haenger = [...p.nichtMoeglich, ...p.proben.filter((x) => x.status === "nicht-moeglich")].filter((x) => /Zeitlimit|Timeout|Zeitbudget/.test(x.grund ?? ""));
  assert.deepEqual(haenger, []);
});

test("E-Mail-Feld hinter „+ Neu“ ohne type=email", T, async () => {
  const [b] = await befunde("feld_typ", "feld-tastatur");
  assert.match(b?.text ?? "", /E-Mail/);
});

test("Doppeltipp: eine hochgezählte Nummer zeigt, dass zweimal ausgeführt wurde", T, async () => {
  assert.equal((await befunde("doppel_nummer", "verhalten-doppelklick")).length, 1);
  const [b] = await befunde("doppel_spaet", "verhalten-doppelklick");
  assert.match(b?.text ?? "", /zweimal.*1002/);
});

test("Doppeltipp: gesperrter Knopf und Uhrzeiten sind kein Befund", T, async () => {
  assert.deepEqual(await befunde("doppel_gesperrt", "verhalten-doppelklick"), []);
  assert.deepEqual(await befunde("doppel_uhrzeit", "verhalten-doppelklick"), []);
});

test("Filter: wird die Ansicht durch Abhaken leer, fehlt ein Hinweis", T, async () => {
  const texte = (await befunde("filter_abhaken", "verhalten-filter-leer")).map((b) => b.text).join(" | ");
  assert.match(texte, /Erledigt/);
  assert.deepEqual(await befunde("filter_abhaken_ok", "verhalten-filter-leer"), []);
});

test("Fehlende Angaben nur per Dialog, ohne Markierung am Feld", T, async () => {
  assert.equal((await befunde("nur_dialog", "verhalten-nur-dialog")).length, 1);
  assert.deepEqual(await befunde("dialog_nennt", "verhalten-nur-dialog"), []);
  assert.deepEqual(await befunde("dialog_markiert", "verhalten-nur-dialog"), []);
});

test("Falsche Telefonnummer: ein technischer Code als Meldung wird gefunden", T, async () => {
  const [b] = await befunde("telefon_code", "verhalten-technische-meldung");
  assert.match(b?.text ?? "", /ERR_PHN_17/);
  assert.deepEqual(await befunde("telefon_ok", "verhalten-technische-meldung"), []);
});

test("Seitenleiste breiter als der Handybildschirm, auch wenn die Seite seitlich überläuft", T, async () => {
  const { f, url } = oeffner("schublade_mobil", { isMobile: true, hasTouch: true });
  const p = await verhaltenProben(f, url, { gesamtMs: 45000, probeMs: 8000 });
  const b = verhaltenBefunde({ proben: p }).befunde.filter((x) => x.art === "verhalten-abgeschnitten");
  assert.match(b.map((x) => x.text).join(" "), /Zur Kasse/);
});

test("Vergangenes Datum: Rechnungsdaten sind richtig, Abholdaten nicht", T, async () => {
  assert.deepEqual(await befunde("datum_rechnung", "verhalten-vergangenes-datum"), []);
  assert.deepEqual(await befunde("datum_kasse", "verhalten-vergangenes-datum"), []);
  assert.equal((await befunde("datum_abholung", "verhalten-vergangenes-datum")).length, 1);
});

test("Doppeltipp: Statistik-Aufrufe sind kein doppeltes Speichern", T, async () => {
  assert.deepEqual(await befunde("doppel_statistik", "verhalten-doppelklick"), []);
  assert.deepEqual(await befunde("doppel_zaehlung", "verhalten-doppelklick"), []);
});

test("Doppeltipp: hochzählende Zeiten sind keine Nummer", () => {
  assert.equal(zaehltHoch(["Zuletzt aktualisiert: vor 2 Sekunden"], ["Zuletzt aktualisiert: vor 3 Sekunden"]), "");
  assert.equal(zaehltHoch(["Angemeldet seit 4 Minuten"], ["Angemeldet seit 5 Minuten"]), "");
  assert.equal(zaehltHoch(["3 s bis zur Weiterleitung"], ["4 s bis zur Weiterleitung"]), "");
  assert.equal(zaehltHoch(["Nr. 1001 um 12:00 Uhr gespeichert"], ["Nr. 1002 um 12:00 Uhr gespeichert"]), "Nr. 1002 um 12:00 Uhr gespeichert");
  assert.equal(zaehltHoch(["3 Aufgaben offen"], ["4 Aufgaben offen"]), "4 Aufgaben offen");
});

test("Ein Dialog, der zur Anmeldung auffordert, meldet keine fehlenden Angaben", T, async () => {
  assert.deepEqual(await befunde("dialog_anmelden", "verhalten-nur-dialog"), []);
  assert.deepEqual(await befunde("dialog_korb", "verhalten-nur-dialog"), []);
});

test("Telefon-Prüfung: ohne Meldung gilt sie nicht als geprüft", T, async () => {
  const r = await proben("telefon_still");
  assert.equal(r.proben.find((x) => x.pruefung === "ungueltige-telefon")?.status, "nicht-moeglich", JSON.stringify(r.proben));
});

test("Auswahlgruppe: fieldset mit aria-label oder aria-labelledby hat einen Namen", T, async () => {
  assert.deepEqual(nur(await lesen("gruppe_verweis"), "verhalten-gruppe-ohne-namen"), []);
});

test("Anrede: Fußzeile und Rechtliches zählen nicht", T, async () => {
  assert.deepEqual(nur(await lesen("anrede_fuss"), "verhalten-anrede-gemischt"), []);
  assert.deepEqual(nur(await lesen("anrede_recht"), "verhalten-anrede-gemischt"), []);
});

test("Filter: hängt ein späterer, bleiben die fertigen Befunde", T, async () => {
  const r = await proben("filter_haengt");
  assert.equal(r.proben.filter((x) => x.pruefung === "filter-leer" && x.status === "befund").length, 2, JSON.stringify(r));
  assert.ok(r.nichtMoeglich.some((x) => x.pruefung === "filter-leer" && x.abbruch), "Zeitlimit ist als Abbruch markiert");
});

test("Vergangenes Datum: auch neben Vergangenheitsfeldern und bei Feldnamen", T, async () => {
  const a = await befunde("datum_reparatur", "verhalten-vergangenes-datum");
  assert.equal(a.length, 1);
  assert.match(a[0].text, /Wunschtermin/);
  assert.equal((await befunde("datum_feldname", "verhalten-vergangenes-datum")).length, 1);
});

test("Vergangenes Datum: Protokoll, Pflege, letzter Termin und Wareneingang sind richtig", T, async () => {
  for (const seite of ["datum_stunden", "datum_pflanzen", "datum_zahnarzt", "datum_wareneingang"]) assert.deepEqual(await befunde(seite, "verhalten-vergangenes-datum"), [], seite);
});

test("Ablehnung per Dialog ist keine angenommene Eingabe", T, async () => {
  assert.deepEqual(await befunde("dialog_ablehnung", "verhalten-ungueltige-mail"), []);
});

test("Nur-Dialog: auch übliche Formulierungen zählen", T, async () => {
  for (const seite of ["dialog_erneut", "dialog_trage", "dialog_nichtgespeichert"]) assert.equal((await befunde(seite, "verhalten-nur-dialog")).length, 1, seite);
});

test("Doppeltipp: Autospeichern und Vorschau sind kein doppeltes Absenden", T, async () => {
  assert.deepEqual(await befunde("doppel_autosave", "verhalten-doppelklick"), []);
  assert.deepEqual(await befunde("doppel_vorschau", "verhalten-doppelklick"), []);
});

test("Doppeltipp: auch mit Zeitstempel, an fremde Schnittstelle oder ohne Textfeld", T, async () => {
  for (const seite of ["doppel_zeitstempel", "doppel_fremd", "doppel_werte"]) assert.equal((await befunde(seite, "verhalten-doppelklick")).length, 1, seite);
});

test("Zeile mit Eingabefeldern anfügen ist Absicht, kein leerer oder doppelter Eintrag", T, async () => {
  const p = await proben("positionen");
  const arten = verhaltenBefunde({ proben: p }).befunde.map((b) => b.art);
  assert.ok(!arten.includes("verhalten-doppelklick") && !arten.includes("verhalten-leer-absenden"), JSON.stringify(arten));
});

test("Gefundene Formulare überstehen ein Zeitlimit bei der Suche", T, async () => {
  const { f, url } = oeffner("langsam_neu");
  const r = await verhaltenProben(f, url, { gesamtMs: 60000, probeMs: 4000 });
  assert.ok([...r.proben, ...r.nichtMoeglich].some((x) => x.pruefung === "leer-absenden"), JSON.stringify(r));
});

test("Vergangenes Datum: Rechnung, Abrechnung und Zeiterfassung sind richtig", T, async () => {
  for (const seite of ["datum_rechnung", "datum_reisekosten", "datum_fahrtzeit"]) assert.deepEqual(await befunde(seite, "verhalten-vergangenes-datum"), [], seite);
});

test("Vergangenes Datum: auch bei „letzte Plätze“, „Vorverkauf“ und Anreise mit Abreise", T, async () => {
  for (const seite of ["datum_lastminute", "datum_vorverkauf", "datum_anreise"]) assert.equal((await befunde(seite, "verhalten-vergangenes-datum")).length, 1, seite);
});

test("Angefügte Eingabezeilen: auch mit E-Mail-Feld oder nur Auswahl und Zahlen", T, async () => {
  for (const seite of ["zeile_email", "zeile_auswahl"]) {
    const arten = verhaltenBefunde({ proben: await proben(seite) }).befunde.map((b) => b.art);
    assert.ok(!arten.includes("verhalten-doppelklick") && !arten.includes("verhalten-leer-absenden"), seite + " " + JSON.stringify(arten));
  }
});

test("Doppeltipp: ein Formular in einer Karte zählt nicht als neue Zeile", T, async () => {
  assert.equal((await befunde("karte_formular", "verhalten-doppelklick")).length, 1);
});

test("Ablehnung per Dialog mit „angemeldet sein“, „unsuccessful“ oder „cannot“ ist kein Erfolg", T, async () => {
  for (const seite of ["dialog_angemeldet", "dialog_unsuccessful", "dialog_cannot"]) assert.deepEqual(await befunde(seite, "verhalten-ungueltige-mail"), [], seite);
});

test("Einträge mit Mengenfeld und Einheit sind keine Eingabezeilen", T, async () => {
  assert.equal((await befunde("mengen_liste", "verhalten-doppelklick")).length, 1);
  assert.equal((await befunde("mengen_liste", "verhalten-leer-absenden")).length, 1);
});

test("Hinter „+“ Gemessenes bekommt keine Stelle auf dem Startbild", T, async () => {
  const b = await befunde("hinter_plus", "verhalten-leer-absenden");
  assert.equal(b.length, 1);
  assert.deepEqual(b[0].boxen, []);
});
