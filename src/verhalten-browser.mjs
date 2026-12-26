// LeifUI Verhalten – Prüfung im Browser.
//  verhaltenLesen(page)           liest nur: Tastaturweg, Namen, Überdeckung, abgeschnittene Knöpfe, versteckte
//                                  Schalter, Auswahlgruppen ohne Namen, gemischte Anrede.
//  verhaltenProben(oeffnen, url)  bedient die Seite: nur lokal, hinter dem Netzwächter, jede Probe in einem frischen Kontext.
import { netzWaechter, probierbar } from "./formular-browser.mjs";
import { ohneToken } from "./projekt-regeln.mjs";

const MAIL_OK = "probe@beispiel.test";
const MAIL_FALSCH = "kein-mail-adresse";
const zukunft = () => new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
const VERGANGEN = "2019-03-04";
const ENDE_FELD = /abreise|check-?out|rückfahrt|rückflug|rückgabe|\breturn|departure|\bbis\b|\bende?(datum|date)?\b|\bend[ _-]?date|\buntil\b/i;
const tagDanach = (d) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
const P = () => `Probe-${Math.random().toString(36).slice(2, 8)}`;
const fehlerText = (e) => ohneToken(String(e?.message || e).split("\n")[0]).slice(0, 160);

/**
 * Läuft im Browser als eine Funktion. Wird als Text eingespielt (page.evaluate mit Text umgeht Seiten-CSP),
 * legt window.__leifui_v an und ändert sonst nichts. Alle Helfer stecken hier drin, damit nichts von außen fehlt.
 */
function browserlib() {
  const FOKUS = "a[href],button,input:not([type=hidden]),select,textarea,summary";
  const WALZE = "[role=tablist],[role=menu],[role=menubar],[role=radiogroup],[role=toolbar],[role=listbox],[role=grid],[role=tree]";
  const KLICK_ROLLE = ["button", "tab", "link", "menuitem"];
  const FEHLER = /bitte|pflicht|fehl|ungült|ungueltig|gültig|korrekt|überprüf|prüfe|falsch|unvollständig|nicht erkannt|eingeben|erforderlich|ausfüllen|angeben|required|invalid|check|please|must\b|muss\s/i;
  const ERFOLG = /(?<!\b(?:nicht|nie|keine?[mnr]?)\s+)(?:gespeichert|hinzugefügt|hinzugefuegt|erfolgreich|gebucht|angelegt|gesendet|eingetragen|erstellt|gelöscht|geleert|bestätigt|bestätigung|buchungsnummer|eingegangen|reserviert|angemeldet|eingeloggt|registriert|willkommen|vielen dank|danke|saved|success|added|created|thank you|thanks|sent|booked|confirmed|submitted|signed in|logged in|welcome)/i;
  // Zählt jede Absendung eines Formulars (auch die zweite eines Doppeltipps); fest eingebaut, nach dem Laden nachgerüstet.
  if (!window.__leifui_subs) { window.__leifui_subs = 0; document.addEventListener("submit", () => { window.__leifui_subs++; }, true); }
  const LEER = /keine\s|nichts|leer|nicht gefunden|0 (einträge|treffer|ergebnisse)/i;
  // Geld, Bestellung und Konto werden nie angetippt, egal ob als Knopf, Reiter, Filter, Zeile oder Enter. Nur die
  // Löschprobe darf „Konto löschen“ antippen: dabei erreicht nichts den Server.
  const HART = /bezahl|\bzahlen\b|zahlung|kostenpflicht|\bkauf|\bbestell|vorbestell|checkout|\bkasse|abmeld|logout|log ?out|log ?off|sign ?out|sign ?off|ausloggen|\b(pay|buy|order|purchase|donate|subscribe|unsubscribe)\b|spende|überweis|transfer|abbuch|\baufladen|top ?up|lastschrifteinzug|einzahl|auszahl|abheb|begleich|einlös|storni?er|storno|\bgeld\b|\babo\b|abonnier|kündig|abbestell|sperren|deaktivier|deactivat|terminat|close (my )?account|(konto|account|profil) ?(auf)?(lösen|schließen)|versend|veröffentlich|publish|deploy/i;
  const GELD = /[€$£¥]\s*\d|\d(?:[.,][-–—]*)?\s*(€|\$|£|¥|eur\b|euro|chf\b|usd\b|gbp\b|dollar)|\b(eur|chf|usd|gbp|euro)\s*\d/i;
  // Löschen tippt nur die jeweilige Löschprobe an, sonst niemand.
  const SPERRE = new RegExp(`${HART.source}|lösch|entfern|leeren|zurücksetz|\\b(delete|remove|trash|erase|reset)\\b|${GELD.source}`, "i");
  // Zeilen, in denen auch „×“ nichts Harmloses ist.
  const HEIKEL = /\babo|abonnement|konto|account|zahlung|kreditkarte|iban/i;
  const sichtbar = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && !e.closest("[hidden],[aria-hidden=true],[inert]"); };
  const txt = (e) => String(e.innerText || e.value || e.textContent || "").replace(/\s+/g, " ").trim();
  // Alles, woran man ein Element erkennt: auch Namen, die nur in title, aria-label oder einem Bild stehen.
  const kennung = (e) => [txt(e), e.getAttribute("aria-label"), e.getAttribute("title"), (e.getAttribute("aria-labelledby") || "").split(/\s+/).map((i) => document.getElementById(i)?.textContent || "").join(" "), e.getAttribute("value"), [...e.querySelectorAll("img[alt]")].map((i) => i.alt).join(" "), [...(e.labels ?? [])].map((l) => txt(l)).join(" ")].map((x) => String(x || "").replace(/\s+/g, " ").trim()).filter(Boolean).join(" | ").slice(0, 300);
  const gesperrt = (e) => SPERRE.test(kennung(e));
  // Auswahlfelder, die eine Zahlung oder ein Abo festlegen, bleiben leer; Zustimmungen (AGB, Datenschutz) werden angehakt.
  const ZUSTIMMEN = /agb|akzept|zustimm|einverstanden|datenschutz|terms|accept|agree|consent|privacy/i;
  const WAHL_TABU = /bezahlen|\bzahlen\b|kostenpflicht|\bkaufen\b|\bbestellen\b|\babo\b|abonnier|spende|\bpay\b|\bbuy\b|subscribe|donate/i;
  const ZAHLART = /zahlungsart|zahlart|zahlungsmethode|zahlungsweise|zahlungsmittel|zahlen (mit|per)|payment method|pay with/i;
  const ZAHLMITTEL = /paypal|kreditkarte|credit ?card|\bdebit|\bsepa\b|lastschrift|klarna|sofortüberweisung|apple ?pay|google ?pay/i;
  const ZEITRAUM = /monat|month|jahr|jähr|year|woche|wöch|week|quartal|\/ ?mo\b|mtl\./i;
  const ABOWAHL = /\babos?\b|abonnement|mitglied|tarif|membership|subscription|\bplans?\b|zahlungsart|zahlart|zahlungsmethode|zahlen mit|payment|billing/i;
  const gruppeVon = (e) => { const g = e.closest("fieldset,[role=radiogroup],[role=group]"); return g ? `${g.querySelector(":scope > legend")?.textContent || ""} ${g.getAttribute("aria-label") || ""}` : ""; };
  const wahlTabu = (e, gruppe = gruppeVon(e)) => {
    const k = kennung(e);
    // Zustimmungen werden angehakt, außer sie legen Kosten fest.
    if (ZUSTIMMEN.test(k) && !/kostenpflicht|zahlungspflicht|\babo\b|abonnier/i.test(k)) return false;
    return ZAHLART.test(gruppe) || WAHL_TABU.test(k) || ZAHLMITTEL.test(k) || (GELD.test(k) && (ZEITRAUM.test(k) || ABOWAHL.test(gruppe)));
  };
  // Auswahlliste: die erste Option, die weder Zahlung noch Abo festlegt.
  const ersteWahl = (s) => { const g = `${labelVon(s)} ${s.name} ${s.id} ${gruppeVon(s)}`; return [...s.options].findIndex((o, i) => i > 0 && !o.disabled && !wahlTabu(o, g)); };
  const darf = (e, k) => Boolean(e) && kennung(e) === k;
  const name = (e) => {
    const ids = (e.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean).map((i) => document.getElementById(i)?.textContent || "").join(" ");
    const bild = [...e.querySelectorAll("img[alt]")].map((i) => i.alt).join(" ");
    return String(ids || e.getAttribute("aria-label") || e.getAttribute("title") || (e.tagName === "INPUT" ? e.value : txt(e)) || bild).replace(/\s+/g, " ").trim();
  };
  const sel = (e) => {
    if (e.id && document.querySelectorAll("#" + CSS.escape(e.id)).length === 1) return "#" + CSS.escape(e.id);
    const teile = [];
    for (let k = e; k && k.parentElement; k = k.parentElement) {
      teile.unshift(`${k.tagName.toLowerCase()}:nth-child(${[...k.parentElement.children].indexOf(k) + 1})`);
      const s = teile.join(" > ");
      if (document.querySelectorAll(s).length === 1) return s;
    }
    return teile.join(" > ");
  };
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const imBild = (e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const tabbar = (e) => !e.disabled && e.getAttribute("tabindex") !== "-1" && (e.matches(FOKUS) || e.hasAttribute("tabindex"));
  const erreichbar = (e) => {
    if (e.hasAttribute("tabindex") && Number(e.getAttribute("tabindex")) >= 0) return true;
    if ([...e.querySelectorAll(FOKUS + ",[tabindex]")].some(tabbar)) return true;
    if (e.closest("a[href],button,label,[tabindex]:not([tabindex='-1'])")) return true;
    const walze = e.closest(WALZE);
    if (walze && [...walze.querySelectorAll(FOKUS + ",[tabindex]")].some(tabbar)) return true;
    // Eigener Haken: sichtbares Kästchen neben einem versteckten, fokussierbaren Feld.
    const haken = !txt(e) && e.parentElement?.querySelector("input[type=checkbox],input[type=radio]");
    if (haken && tabbar(haken) && getComputedStyle(haken).visibility !== "hidden" && getComputedStyle(haken).display !== "none") { const r = haken.getBoundingClientRect(); if (Number(getComputedStyle(haken).opacity) <= 0.05 || r.width <= 1 || r.height <= 1 || r.right < 0) return true; }
    return false;
  };
  const pfad = (e) => { const t = []; for (let k = e; k && k.parentElement; k = k.parentElement) t.unshift(`${k.tagName}${[...k.parentElement.children].indexOf(k)}`); return t.join(">"); };
  // Oberflächentexte und Meldungen (nicht die Listen-Inhalte der Nutzer), z. B. für die Anrede.
  const oberflaeche = () => [...document.querySelectorAll("h1,h2,h3,h4,p,label,button,legend,summary,small,output,[role=alert],[role=status],[aria-live],[class*=toast i],[class*=meldung i],[class*=message i],[class*=msg i],[class*=error i],[class*=fehler i]")]
    .filter((e) => sichtbar(e) && !e.closest("li,tr,article,blockquote,footer,[role=contentinfo],[role=listitem],[role=row]")).map((e) => txt(e).slice(0, 160))
    // Rechtstexte siezen fast immer, auch wenn die App duzt.
    .filter((t) => t && !/datenschutz|impressum|\bagb\b|nutzungsbedingungen|widerrufs|privacy|terms of/i.test(t)).slice(0, 80);
  const statisch = () => {
    const tastatur = [], klickbar = [];
    for (const e of document.querySelectorAll("body *")) {
      if (e.matches(FOKUS + ",label,[contenteditable=true]")) continue;
      const rolle = e.getAttribute("role") || "";
      const zeiger = getComputedStyle(e).cursor === "pointer";
      if (!(zeiger || e.hasAttribute("onclick") || KLICK_ROLLE.includes(rolle))) continue;
      if (!sichtbar(e) || e.closest("[aria-hidden=true],[inert]") || /backdrop|overlay|scrim/i.test(String(e.className))) continue;
      // Nur der äußerste klickbare Bereich zählt: Kinder erben den Zeiger.
      let klickbarerVorfahr = false;
      for (let k = e.parentElement; k && k !== document.body; k = k.parentElement) {
        if (sichtbar(k) && (getComputedStyle(k).cursor === "pointer" || k.hasAttribute("onclick") || KLICK_ROLLE.includes(k.getAttribute("role") || ""))) { klickbarerVorfahr = true; break; }
      }
      if (klickbarerVorfahr) continue;
      klickbar.push(e);
      const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight) {
        const oben = document.elementFromPoint(cx, cy);
        if (!oben || !(e === oben || e.contains(oben))) continue; // von etwas Fremdem verdeckt: nicht bewerten
      }
      if (erreichbar(e)) continue;
      tastatur.push({ text: name(e).slice(0, 60) || "(ohne Text)", selektor: sel(e), box: box(e), pfad: pfad(e) });
    }
    const namenlos = [];
    for (const e of document.querySelectorAll("button,a[href],[role=button],[role=link],[role=tab],[role=menuitem],input[type=button],input[type=submit],input[type=reset]")) {
      if (!sichtbar(e)) continue;
      const n = name(e);
      if (!n || /[\p{L}\p{N}]/u.test(n)) continue; // ganz ohne Namen melden schon axe und „ohne-namen“
      namenlos.push({ text: n, selektor: sel(e), box: box(e), tag: e.tagName.toLowerCase(), pfad: pfad(e) });
    }
    // „Aufgabe(n)“: die Mehrzahl wurde nicht ausgerechnet.
    const plural = [...new Set(document.body.innerText.match(/\p{L}{2,}\((?:n|e|s|en|er)\)/gu) || [])].slice(0, 5);
    // Sichtbare Fehlercodes und kaputte Werte; Code-Beispiele zählen nicht.
    const kaputt = /\b(?:ERR|ERROR|EXC)[_-][A-Z0-9_]{2,}\b|\[object \w+\]|\bundefined\b|\bNaN\b|\bInvalid Date\b/;
    const technik = [];
    for (const e of document.querySelectorAll("body *")) {
      if (technik.length >= 5) break;
      if (e.closest("code,pre,kbd,samp,script,style,textarea") || !sichtbar(e)) continue;
      const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(" ").replace(/\s+/g, " ").trim();
      if (kaputt.test(t)) technik.push({ text: t.slice(0, 60), selektor: sel(e), box: box(e), pfad: pfad(e) });
    }
    // Teilweise oder ganz hinter einer Kante, die sich nicht wischen lässt. Karussells und Wischleisten zählen nicht.
    const abgeschnitten = [];
    const KARUSSELL = /carousel|karussell|slider|swiper|slide|splide|embla|flickity|glide|slick|keen|marquee|ticker|track|rail/i;
    const wurzelStil = getComputedStyle(document.documentElement), rumpfStil = getComputedStyle(document.body);
    // overflow-x von <body> wirkt auf das ganze Fenster, solange <html> sichtbar lässt.
    const fensterKappt = /hidden|clip/.test(wurzelStil.overflowX) || (wurzelStil.overflowX === "visible" && /hidden|clip/.test(rumpfStil.overflowX));
    const kanteVon = (e) => {
      let s = getComputedStyle(e);
      if (s.position === "fixed") return null;
      let absolut = s.position === "absolute", kante = null;
      for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        s = getComputedStyle(p);
        if (KARUSSELL.test(String(p.className)) || s.transform !== "none" || s.scrollSnapType !== "none" || s.touchAction === "pan-y") return null;
        // Absolut Gesetztes schneidet nur ab, wer selbst positioniert ist.
        if (absolut && s.position === "static") continue;
        absolut = s.position === "absolute";
        if (/auto|scroll/.test(s.overflowX)) return kante;
        if (!kante && /hidden|clip/.test(s.overflowX)) kante = p.getBoundingClientRect();
        if (s.position === "fixed") return kante;
      }
      return kante ?? (fensterKappt ? { left: 0, right: innerWidth } : null);
    };
    // Auch nackte klickbare Flächen: Reiter und Knöpfe aus <div> werden sonst übersehen.
    const knoepfe = [...new Set([...document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=tab]"), ...klickbar])].filter(sichtbar);
    for (const e of knoepfe) {
      if (abgeschnitten.length >= 8) break;
      const kante = kanteVon(e);
      if (!kante) continue;
      const r = e.getBoundingClientRect();
      const rechts = fensterKappt ? Math.min(kante.right, innerWidth) : kante.right, links = fensterKappt ? Math.max(kante.left, 0) : kante.left;
      const angeschnitten = (r.right > rechts + 6 && r.left < rechts - 1) || (r.left < links - 6 && r.right > links + 1);
      // Ganz rechts draußen zählt nur in einer Reihe, von der andere Knöpfe zu sehen sind.
      const reihe = e.parentElement.children.length === 1 ? e.parentElement.parentElement : e.parentElement;
      const weg = r.left >= rechts - 1 && knoepfe.some((g) => { if (g === e || !reihe.contains(g)) return false; const q = g.getBoundingClientRect(); return q.left < rechts - 1 && q.top < r.bottom && q.bottom > r.top; });
      if (angeschnitten || weg) abgeschnitten.push({ text: name(e).slice(0, 60) || "(ohne Text)", selektor: sel(e), box: box(e), ganz: weg, pfad: pfad(e) });
    }
    // Kästchen und Radios mit display:none: der sichtbare Ersatz bekommt keinen Tastaturfokus.
    const schalter = [];
    for (const i of document.querySelectorAll("input[type=checkbox],input[type=radio]")) {
      if (schalter.length >= 10 || i.disabled) continue;
      const s = getComputedStyle(i);
      if (s.display !== "none" && s.visibility !== "hidden") continue;
      const l = i.labels?.[0], ERSATZ = "[tabindex],button,a[href],[role=switch],[role=checkbox],[role=radio]";
      if (!l || !sichtbar(l) || l.closest(ERSATZ) || l.querySelector(ERSATZ)) continue;
      // Ohne eigenen Text: die erste Zeile daneben, nicht der ganze Erklärtext.
      const zeile = String(l.parentElement.innerText || "").trim().split("\n")[0].trim();
      schalter.push({ text: (name(l) || zeile).slice(0, 60) || "(Schalter)", selektor: sel(l), box: box(l), pfad: pfad(l) });
    }
    // Radios ohne Gruppennamen: Vorleseprogramme nennen dann nur die Antworten, nicht die Frage.
    const gruppen = [];
    const radios = [...document.querySelectorAll("input[type=radio]")].filter((r) => r.name && !r.closest("[hidden],[inert],[aria-hidden=true]"));
    const flaeche = (r) => r.labels?.[0] || r;
    for (const n of new Set(radios.map((r) => r.name))) {
      const g = radios.filter((r) => r.name === n);
      if (g.length < 2 || !g.some((r) => sichtbar(r) || sichtbar(flaeche(r)))) continue;
      if (g.every((r) => r.closest("fieldset")?.querySelector(":scope > legend")?.textContent.trim() || r.closest("fieldset[aria-label],fieldset[aria-labelledby],[role=radiogroup][aria-label],[role=radiogroup][aria-labelledby],[role=group][aria-label],[role=group][aria-labelledby]"))) continue;
      const kasten = g[0].closest("fieldset,[role=radiogroup],form,div") || g[0].parentElement;
      gruppen.push({ text: g.map((r) => name(flaeche(r))).filter(Boolean).slice(0, 3).join(" / ") || n, selektor: sel(kasten), box: box(kasten), pfad: pfad(kasten) });
    }
    return { tastatur: tastatur.slice(0, 40), namenlos: namenlos.slice(0, 40), plural, technik, abgeschnitten, schalter, gruppen, oberflaeche: oberflaeche() };
  };
  // Eigene Scrollbereiche (App-Gerüst): erst ganz nach unten, sonst gilt Erreichbares als verdeckt.
  const rollbereiche = () => [...document.querySelectorAll("body *")].filter((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  const ansEnde = () => { window.__leifui_rollen = rollbereiche().map((e) => [e, e.scrollTop]); for (const [e] of window.__leifui_rollen) e.scrollTo({ top: e.scrollHeight, behavior: "instant" }); scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }); };
  const zurueckRollen = (y) => { for (const [e, t] of window.__leifui_rollen || []) e.scrollTo({ top: t, behavior: "instant" }); scrollTo({ top: y, behavior: "instant" }); };
  const verdeckung = () => {
    const out = [];
    const rollbar = document.documentElement.scrollHeight > innerHeight + 4 || (window.__leifui_rollen || []).length > 0;
    for (const e of document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,[role=button],p,li,h1,h2,h3,h4,label")) {
      if (!sichtbar(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.bottom > innerHeight || r.top < 0 || r.width < 2) continue;
      if (e.matches("p,li,h1,h2,h3,h4,label") && !txt(e)) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const oben = document.elementFromPoint(cx, cy);
      if (!oben || oben === e || e.contains(oben) || oben.contains(e)) continue;
      let fix = null;
      for (let k = oben; k && k !== document.body; k = k.parentElement) { const p = getComputedStyle(k).position; if (p === "fixed" || p === "sticky") { fix = k; break; } }
      if (!fix) continue;
      // Nur Leisten, keine Dialoge oder Abdeckungen. Oben verdeckt ist egal, wenn man hochscrollen kann.
      const f = fix.getBoundingClientRect();
      if (f.height > innerHeight * 0.4 || (rollbar && f.top <= innerHeight / 2)) continue;
      out.push({ text: txt(e).slice(0, 60) || e.getAttribute("aria-label") || e.tagName.toLowerCase(), selektor: sel(e), box: box(e), tag: e.tagName.toLowerCase(), von: sel(fix), vonText: txt(fix).slice(0, 40) });
    }
    return out.slice(0, 20);
  };
  // Ein Eintrag ist eine Listenzeile oder eine Karte; Fehlermeldungen, Toasts und Menüs sind keine Einträge.
  const KARTE = /^(card|karte|item|entry|eintrag)$|[-_](card|karte|item|entry|eintrag)$/i;
  const ZEILE = "li,tr,[role=listitem],[role=row],[role=option]";
  const KEIN_EINTRAG = "nav,header,footer,select,[role=listbox],[role=navigation],[role=tablist],[role=menu],[role=toolbar],[role=alert],[aria-live=assertive],[class*=error i],[class*=fehler i],[class*=toast i],[class*=snack i],[data-sonner-toaster]";
  const zeilenElemente = () => {
    const karten = [...document.querySelectorAll("article,div,section,a")].filter((e) => (e.tagName === "ARTICLE" || [...e.classList].some((c) => KARTE.test(c))) && !e.querySelector(ZEILE + ",article") && !e.parentElement?.closest(ZEILE));
    const blaetter = karten.filter((e) => !karten.some((o) => o !== e && e.contains(o)));
    const listen = [...document.querySelectorAll(ZEILE)].filter((e) => !e.closest(KEIN_EINTRAG));
    const geschwister = (a) => blaetter.some((b) => b !== a && b.parentElement === a.parentElement && b.tagName === a.tagName);
    // Gibt es echte Listenzeilen, ist eine einzelne Karte daneben eine Detail- oder Hinweisfläche.
    return [...listen, ...(listen.length ? blaetter.filter(geschwister) : blaetter)].filter((e) => sichtbar(e) && !e.closest(KEIN_EINTRAG));
  };
  const zaehle = () => zeilenElemente().length;
  const eigenText = (e) => { const k = e.cloneNode(true); for (const x of k.querySelectorAll("button,select,input,[role=button]")) x.remove(); return (k.textContent || "").replace(/\s+/g, " ").trim().slice(0, 200); };
  // Wie oft steht der Probe-Wert sichtbar da? Gleiche Bauart in verschiedenen Zeilen oder Karten = doppelter Eintrag.
  const treffer = (wert) => {
    if (!wert) return { stellen: 0, doppelt: 0 };
    const da = [...document.querySelectorAll("body *")].filter((e) => !e.matches("input,textarea,select,option,script,style") && (e.textContent || "").includes(wert) && ![...e.children].some((c) => (c.textContent || "").includes(wert)) && sichtbar(e) && !e.closest("[aria-live],[role=status],[role=alert],output,[class*=toast i],[class*=snack i]"));
    // Eine Karte, die den Wert selbst trägt, ist ein eigener Eintrag.
    const gruppen = new Map(), eintraege = zeilenElemente();
    for (const e of da) {
      const bau = []; for (let k = e; k && k !== document.body; k = k.parentElement) bau.unshift(k.tagName);
      const s = bau.join(">"); if (!gruppen.has(s)) gruppen.set(s, new Set());
      gruppen.get(s).add(e.closest("li,tr,[role=listitem],[role=row],article") || (eintraege.includes(e) ? e : e.parentElement));
    }
    return { stellen: da.length, doppelt: Math.max(0, ...[...gruppen.values()].map((g) => g.size)) };
  };
  const zeilen = () => [...new Set(document.body.innerText.split("\n").map((z) => z.trim()).filter(Boolean))].slice(0, 400);
  const rueckgaengig = () => [...document.querySelectorAll("button,[role=button],a")].filter((b) => sichtbar(b) && /rückgängig|wiederherstell|zurücknehm|zurückholen|widerruf|löschen aufheben|undo|restore|revert/i.test(txt(b) || b.getAttribute("aria-label") || "")).length;
  const blaetter = (re) => [...document.querySelectorAll("body *")].filter((e) => {
    if (!sichtbar(e)) return false;
    const t = txt(e);
    if (!t || t.length > 260 || !re.test(t)) return false;
    return ![...e.children].some((c) => re.test(txt(c)) && txt(c).length <= 260);
  }).map((e) => ({ text: txt(e).slice(0, 90), box: box(e), live: Boolean(e.closest("[aria-live],[role=status],[role=alert],output")), inDialog: Boolean(e.closest("dialog,[role=dialog],[role=alertdialog],[aria-modal=true]")), inListe: Boolean(e.closest("li,tr,[role=listitem],[role=row],[role=option]")), imBild: imBild(e), fokus: e.contains(document.activeElement), selektor: sel(e) }));
  const rueckfrage = () => [...document.querySelectorAll("dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]")].some(sichtbar) || [...document.querySelectorAll("button,[role=button]")].some((b) => sichtbar(b) && /wirklich|endgültig|unwiderruflich|bist du sicher|sind sie sicher/i.test(txt(b)));
  // Eine angefügte Zeile mit Eingabefeldern (z. B. „Position hinzufügen“) ist Absicht, kein Eintrag. Gezählt werden nur
  // Zeilen, die erst durch den Klick entstanden sind und den bedienten Knopf nicht enthalten.
  const FELD = "input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]),select,textarea";
  const FREI = "input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=url],input[type=search],textarea";
  const unberuehrt = (f) => f.tagName === "SELECT" ? f.selectedIndex <= 0 || [...f.options].every((o) => o.selected === o.defaultSelected) : !f.value || f.value === f.defaultValue || f.value === "0" || f.value === "1";
  // Nur Mengen- oder Auswahlfelder (Eintrag mit Menge und Einheit) zählen nur bei Schaltflächen, die Zeilen anfügen.
  const ZEILE_ANFUEGEN = /position|zeile|reihe|spalte|\bfeld\b|weitere|\brow\b|\bline\b|column|another|\bmore\b/i;
  const eingabeZeile = (e, wert) => {
    const f = [...e.querySelectorAll(FELD)];
    if (!f.length || !f.every(unberuehrt) || (wert && (e.textContent.includes(wert) || f.some((x) => String(x.value).includes(wert))))) return false;
    return f.some((x) => x.matches(FREI)) || (f.length > 1 && ZEILE_ANFUEGEN.test(bedienText));
  };
  let vorherZeilen = null, bedienKnopf = "", bedienText = "";
  const merkeZeilen = (knopf, text) => { vorherZeilen = new WeakSet(zeilenElemente()); bedienKnopf = knopf || ""; bedienText = text || ""; };
  const mitKnopf = (e) => { try { return Boolean(bedienKnopf) && (e.matches(bedienKnopf) || Boolean(e.querySelector(bedienKnopf))); } catch { return false; } };
  const zustand = (wert) => { const z = zeilenElemente(); return { eintraege: z.length, neueEingabeZeilen: vorherZeilen ? z.filter((e) => !vorherZeilen.has(e) && !mitKnopf(e) && eingabeZeile(e, wert)).length : 0, texte: z.map(eigenText), zeilen: zeilen(), treffer: treffer(wert), subs: window.__leifui_subs || 0, fehler: blaetter(FEHLER), erfolg: blaetter(ERFOLG), leer: blaetter(LEER), invalid: document.querySelectorAll(":invalid").length, ariaInvalid: document.querySelectorAll("[aria-invalid=true]").length, dialog: rueckfrage(), rueckgaengig: rueckgaengig(), fokus: document.activeElement?.matches?.("input,textarea,select") ? sel(document.activeElement) : "", text: document.body.innerText.slice(0, 4000) }; };
  const labelVon = (f) => { const l = f.labels?.[0]; return String((l ? txt(l) : "") || f.getAttribute("aria-label") || f.placeholder || f.name || "").replace(/\s+/g, " ").trim(); };
  const bereiche = () => {
    const SPEICH = /speicher|hinzuf|buchen|senden|absend|abschick|anlegen|erstellen|übernehm|eintrag|einlad|reservier|anfrage|anmeld|registrier|teilnehm|zusag|bewerb|\b(add|save|send|submit|book|create|invite|register|sign ?up|rsvp)\b|in den (waren)?korb|in den einkaufswagen/i;
    const out = [];
    for (const b of document.querySelectorAll("button,input[type=submit],input[type=button],[role=button]")) {
      const t = txt(b) || b.getAttribute("aria-label") || "";
      if (!SPEICH.test(t) || gesperrt(b) || !sichtbar(b)) continue;
      let bereich = b.form || null;
      if (!bereich) for (let k = b.parentElement, n = 0; k && n < 5; k = k.parentElement, n++) if (k.querySelector("input:not([type=hidden]),textarea,select")) { bereich = k; break; }
      if (!bereich) continue;
      const roh = [...bereich.querySelectorAll("input,textarea,select")].filter((f) => sichtbar(f) && !["hidden", "submit", "button", "reset", "checkbox", "radio", "file", "image", "color", "range"].includes(f.type) && !f.disabled && !f.readOnly);
      const felder = roh.map((f) => {
        const label = labelVon(f), kennung = `${f.name} ${f.id} ${label} ${f.placeholder || ""}`;
        return { sel: sel(f), tag: f.tagName.toLowerCase(), type: f.tagName === "INPUT" ? f.type : f.tagName.toLowerCase(), pflicht: f.required || f.getAttribute("aria-required") === "true", leer: !f.value, min: f.getAttribute("min") || "", mail: f.type === "email" || (/e-?mail/i.test(kennung) && !/\boder\b|\bor\b|benutzer|nutzername|username|telefon|phone|mobil/i.test(`${label} ${f.placeholder || ""}`)), datum: f.type === "date" || /datum|termin/i.test(kennung), wofuer: kennung.slice(0, 120), menge: (f.type === "number" || f.inputMode === "numeric") && /menge|anzahl|stück|qty|quantity|personen|gäste|teilnehmer|portion/i.test(kennung), geburt: /geburt|birth/i.test(kennung), zahl: /^(numeric|decimal)$/.test(f.inputMode), modus: f.getAttribute("inputmode") || "", label: label.slice(0, 40), haupt: false };
      });
      const frei = (f) => !f.mail && !f.datum && !f.geburt && !f.menge && !f.zahl;
      const haupt = felder.find((f) => f.type === "text" && frei(f)) || felder.find((f) => f.type === "textarea" && frei(f));
      if (haupt) haupt.haupt = true;
      // Auswahl vor den Feldern: Karten und Optionen einer Gruppe, die noch nichts gewählt hat.
      const waehlbar = [];
      for (const fs of bereich.querySelectorAll("fieldset,[role=radiogroup]")) {
        if (fs.querySelector("input:checked")) continue;
        if (fs.querySelector("input[type=radio]")) {
          const radio = [...fs.querySelectorAll("input[type=radio]")].find((r) => !wahlTabu(r));
          if (radio) waehlbar.push({ s: sel(radio), k: kennung(radio) });
          continue;
        }
        const karte = [...fs.querySelectorAll("*")].find((e) => sichtbar(e) && !e.matches("input,select,textarea,button,label,legend,a") && getComputedStyle(e).cursor === "pointer" && !(e.parentElement && getComputedStyle(e.parentElement).cursor === "pointer") && !HART.test(kennung(e)) && !wahlTabu(e));
        if (karte) waehlbar.push({ s: sel(karte), k: kennung(karte) });
      }
      const radios = [...bereich.querySelectorAll("input[type=radio]")].filter((r) => !r.disabled);
      for (const name of new Set(radios.map((r) => r.name))) {
        const gruppe = radios.filter((r) => r.name === name);
        const erste = gruppe.find((r) => !wahlTabu(r));
        if (erste && !gruppe.some((r) => r.checked) && !gruppe.some((r) => waehlbar.some((w) => w.s === sel(r)))) waehlbar.push({ s: sel(erste), k: kennung(erste) });
      }
      for (const c of bereich.querySelectorAll("input[type=checkbox]")) if (!c.checked && !c.disabled && !wahlTabu(c) && (c.required || c.getAttribute("aria-required") === "true" || ZUSTIMMEN.test(labelVon(c)))) waehlbar.push({ s: sel(c), k: kennung(c) });
      out.push({ btn: sel(b), merk: kennung(b), btnText: t.slice(0, 40), btnTyp: b.type || "", formular: Boolean(b.form), novalidate: Boolean(bereich.noValidate), deaktiviert: Boolean(b.disabled), felder: felder.slice(0, 12), waehlbar: waehlbar.slice(0, 10), pflichtLeer: felder.some((f) => f.pflicht && f.leer), kontext: txt(bereich).slice(0, 400), box: box(b) });
      if (out.length >= 3) break;
    }
    return out;
  };
  const bulk = () => {
    const BULK = /\b(alle|alles)\s+(\p{L}+\s+){0,2}(löschen|entfernen|leeren)|(konto|account|profil|projekt|daten|verlauf|liste)\s+(endgültig\s+)?(löschen|leeren)|löschen\s+konto|delete\s+(all|account)|clear\s+all/iu;
    const AUS = /filter|suche|zurücksetz|search|reset/i;
    // Geht es um Geld, Bestellungen oder Abos, wird nicht getippt (Konto löschen ist ausgenommen).
    const TABU = new RegExp(`${HART.source}|${GELD.source}|${ZAHLMITTEL.source}|\\babos?\\b|abonnement`, "i");
    let gesperrt = null;
    for (const b of document.querySelectorAll("button,a[href],[role=button],input[type=button],input[type=submit]")) {
      const t = txt(b) || b.getAttribute("aria-label") || "";
      if (!BULK.test(t) || AUS.test(t) || !sichtbar(b)) continue;
      const ziel = { text: t.slice(0, 60), selektor: sel(b), merk: kennung(b), box: box(b) };
      if (!TABU.test(kennung(b))) return ziel;
      gesperrt ??= { ...ziel, gesperrt: true };
    }
    return gesperrt;
  };
  const filter = () => {
    const FILTER = /^(alle|offen|erledigt|fertig|aktiv|archiv|heute|nur |wichtig|abgeschlossen|ungelesen|geöffnet|offene|todo|fällig|überfällig|bestätigt|gebucht|kommend|vergangen|erledigte|all\b|open\b|done\b|active\b|completed\b|today\b|archived\b)/i;
    // „Alle löschen“ oder „Alle bestätigen“ sind Aktionen: nach „Alle“ folgt ein kleingeschriebenes Wort.
    const AKTION = /^[Aa]lle\s+\p{Ll}/u;
    const out = [];
    for (const b of document.querySelectorAll("button,[role=tab],[role=button],input[type=button]")) {
      const t = txt(b) || b.getAttribute("aria-label") || "";
      if (!t || t.length > 30 || !FILTER.test(t) || AKTION.test(t) || gesperrt(b) || /speicher|hinzu/i.test(t) || !sichtbar(b) || b.disabled) continue;
      out.push({ text: t, selektor: sel(b), merk: kennung(b) });
    }
    return out.slice(0, 4);
  };
  const reiter = () => {
    const tabs = [...document.querySelectorAll("[role=tab],[data-tab]")].filter((t) => sichtbar(t) && !gesperrt(t)).slice(0, 8).map((t) => ({ text: name(t).slice(0, 40), selektor: sel(t), merk: kennung(t), gewaehlt: t.getAttribute("aria-selected") === "true" || /aktiv|active|selected|current/i.test(String(t.className)) }));
    const felder = [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=search]),textarea")].filter((f) => sichtbar(f) && !f.disabled && !f.readOnly && !f.closest("nav,header,[role=tablist]") && !/such|search|filter/i.test(`${f.placeholder} ${f.name} ${f.id}`));
    const leiste = document.querySelector("[role=tab],[data-tab]")?.parentElement;
    const feld = felder.find((f) => leiste && leiste.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) || felder[0];
    return { tabs, feld: feld ? sel(feld) : "", feldText: feld ? labelVon(feld).slice(0, 40) : "", feldBox: feld ? box(feld) : null };
  };
  // Offene Seitenleisten und Menüs: Knöpfe daneben und der leere Warenkorb ohne Hinweis.
  const OEFFNET = /warenkorb|cart|basket|(?<!\p{L})menü(?!\p{L})|\bmenu\b|hamburger|seitenleiste|drawer|sidebar|\bfilter\b/iu;
  // Aus dem Bild geschobene Menüs (Seitenleisten zu) sind keine Öffner.
  const seitlichImBild = (e) => { const r = e.getBoundingClientRect(); return r.right > 1 && r.left < innerWidth - 1; };
  const schubladenKnopf = () => {
    return [...document.querySelectorAll("button,[role=button],a[href^='#'],a:not([href])")].filter((b) => {
      const t = `${txt(b)} ${b.getAttribute("aria-label") || ""} ${b.getAttribute("title") || ""} ${b.id} ${b.getAttribute("class") || ""}`;
      return OEFFNET.test(t) && !/in den|hinzu|\badd\b/i.test(t) && !gesperrt(b) && sichtbar(b) && seitlichImBild(b) && !b.disabled;
    }).slice(0, 3).map((k) => ({ text: (name(k) || k.id).slice(0, 40), selektor: sel(k), merk: kennung(k), box: box(k), warenkorb: /warenkorb|cart|basket/i.test(`${name(k)} ${k.id} ${k.getAttribute("class") || ""}`) }));
  };
  const flaechen = () => [...document.querySelectorAll("body *")].filter((e) => {
    if (getComputedStyle(e).position !== "fixed" && !e.matches("dialog[open],[role=dialog],[role=alertdialog]")) return false;
    if (!sichtbar(e)) return false;
    const r = e.getBoundingClientRect(), b = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)), h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return b * h > innerWidth * innerHeight * 0.25;
  });
  const merken = () => { window.__leifui_flaechen = new Set(flaechen()); };
  const schublade = (warenkorb) => {
    const neu = flaechen().filter((e) => !window.__leifui_flaechen?.has(e));
    if (!neu.length) return null;
    const abgeschnitten = [];
    // Auf dem Handy zählt, was zu sehen ist: läuft die Seite seitlich über, ist innerWidth breiter als der Bildschirm.
    const sichtBreite = Math.min(innerWidth, window.visualViewport?.width ?? innerWidth);
    for (const o of neu) for (const k of o.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,[role=button]")) {
      if (abgeschnitten.length >= 8 || !sichtbar(k)) continue;
      let wischbar = false;
      for (let p = k.parentElement; p && p !== o.parentElement; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) { wischbar = true; break; }
      if (wischbar) continue;
      const r = k.getBoundingClientRect(), weg = r.right <= 1 || r.left >= sichtBreite - 1;
      if (weg || r.left < -6 || r.right > sichtBreite + 6) abgeschnitten.push({ text: name(k).slice(0, 60) || "(ohne Text)", selektor: sel(k), box: box(k), ganz: weg, pfad: pfad(k) });
    }
    // Summe 0, keine Einträge und kein Wort dazu, dass nichts darin liegt.
    const text = neu.map((o) => o.innerText).join("\n");
    const leererWarenkorb = warenkorb && /(^|[^\d.,])0([.,]00)?\s*(€|eur\b)|(€|eur)\s*0([.,]00)?(?![\d.,])/i.test(text)
      && !/leer|keine|noch nichts|empty|nothing/i.test(text) && !zeilenElemente().some((z) => neu.some((o) => o.contains(z)));
    return { abgeschnitten, leererWarenkorb };
  };
  // Erster Listeneintrag, dessen Antippen nichts Kritisches auslöst.
  const eintrag = () => { const z = zeilenElemente().find((e) => !gesperrt(e)); return z ? { selektor: sel(z), merk: kennung(z) } : null; };
  const tabuVorgabe = (e) => {
    const f = e?.form;
    const b = f && [...f.elements].find((x) => x.matches("button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]"));
    return b && gesperrt(b) ? kennung(b).slice(0, 30) : "";
  };
  const oeffner = () => {
    const NEU = /^\s*[+＋]|(^|\s)(neu\w*|hinzufügen|anlegen|erstellen|eintragen|new|add|create|bearbeiten|edit)(\s|$)/i;
    const titel = (b) => String(txt(b) || b.getAttribute("aria-label") || b.getAttribute("title") || "").trim();
    return [...document.querySelectorAll("button,[role=button],a:not([href]),a[href^='#']")]
      .filter((b) => { const t = titel(b); return (NEU.test(t) || (!t && /(^|[-_ ])(fab|add|plus|new|neu)($|[-_ ])/i.test(`${b.id} ${b.getAttribute("class") || ""}`))) && !gesperrt(b) && sichtbar(b) && !b.disabled; })
      .slice(0, 4).map((b) => ({ text: titel(b).slice(0, 40), selektor: sel(b), merk: kennung(b) }));
  };
  const suche = () => {
    const f = [...document.querySelectorAll("input")].find((i) => (i.type === "search" || (i.type === "text" && /such|search|filter/i.test(`${i.placeholder} ${i.getAttribute("aria-label") || ""} ${i.name} ${i.id}`))) && sichtbar(i) && !i.disabled && !i.readOnly);
    return f ? { text: labelVon(f).slice(0, 40), selektor: sel(f), box: box(f) } : null;
  };
  // „×“ oder „Löschen“ in genau einem Eintrag; Schließen, Filter-Chips und Hinweise zählen nicht.
  const einzel = () => {
    for (const z of zeilenElemente()) {
      if (/chip|tag|toast|badge/i.test(String(z.className))) continue;
      const k = [...z.querySelectorAll("button,[role=button],a[href^='#']")].find((e) => {
        const t = txt(e), n = `${e.getAttribute("aria-label") || ""} ${e.getAttribute("title") || ""}`;
        if (!sichtbar(e) || e.disabled || /schlie(ß|ss)|close|dismiss|filter|abwählen/i.test(`${n} ${e.className}`)) return false;
        if (HART.test(kennung(e)) || GELD.test(kennung(e)) || HEIKEL.test(txt(z))) return false;
        return /^(×|✕|✖|🗑️?)$/.test(t) || /^(löschen|entfernen|delete|remove)\b/i.test(t) || /löschen|entfernen|delete|remove|trash/i.test(n);
      });
      if (k) return { text: (txt(k) || k.getAttribute("aria-label") || "×").slice(0, 30), selektor: sel(k), merk: kennung(k), box: box(k) };
    }
    return null;
  };
  // Zählt jede Änderung am Dokument seit dem letzten „beobachten“.
  const beobachten = () => {
    window.__leifui_beob?.disconnect();
    window.__leifui_mut = 0;
    window.__leifui_beob = new MutationObserver((l) => { window.__leifui_mut += l.length; });
    window.__leifui_beob.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  };
  const mutationen = () => window.__leifui_mut || 0;
  const haken = () => {
    for (const z of zeilenElemente()) {
      const c = z.querySelector("input[type=checkbox]");
      if (c && !c.disabled && sichtbar(c) && !gesperrt(c) && !gesperrt(z)) return { selektor: sel(c), merk: kennung(c) };
    }
    return null;
  };
  window.__leifui_v = { haken, ersteWahl, darf, gesperrt, schubladenKnopf, merken, schublade, oberflaeche, eintrag, suche, einzel, beobachten, mutationen, oeffner, statisch, verdeckung, ansEnde, zurueckRollen, zaehle, merkeZeilen, zustand, bereiche, bulk, filter, reiter, tabuVorgabe };
}

// Als Text: page.evaluate(Text) läuft ohne Seiten-CSP-Prüfung.
const HELFER = "(" + browserlib.toString() + ")()";

/** Lesen: nur Ansehen. Die Seite wird ans Ende gescrollt und danach wieder zurückgesetzt. */
export async function verhaltenLesen(page) {
  const aus = { tastatur: [], namenlos: [], plural: [], technik: [], abgeschnitten: [], schalter: [], gruppen: [], oberflaeche: [], verdeckt: [], geprueft: [], nichtMoeglich: [] };
  try {
    await page.evaluate(HELFER);
    const s = await page.evaluate(() => window.__leifui_v.statisch());
    Object.assign(aus, { tastatur: s.tastatur, namenlos: s.namenlos, plural: s.plural, technik: s.technik, abgeschnitten: s.abgeschnitten, schalter: s.schalter, gruppen: s.gruppen, oberflaeche: s.oberflaeche });
    aus.geprueft.push("tastatur", "namen");
  } catch (e) { aus.nichtMoeglich.push({ pruefung: "tastatur/namen", grund: fehlerText(e) }); }
  const lage = await page.evaluate(() => scrollY).catch(() => null);
  try {
    aus.verdeckt = await page.evaluate(async () => { window.__leifui_v.ansEnde(); await new Promise((r) => setTimeout(r, 300)); return window.__leifui_v.verdeckung(); });
    aus.geprueft.push("verdeckt");
  } catch (e) { aus.nichtMoeglich.push({ pruefung: "verdeckt", grund: fehlerText(e) }); }
  finally { if (lage !== null) await page.evaluate((y) => window.__leifui_v.zurueckRollen(y), lage).catch(() => {}); }
  return aus;
}

/** Gleiche Anfrage = gleiche Methode, Pfad und Inhalt (ohne Zeitstempel und Zufalls-Kennungen). */
const anfrageSchluessel = (q) => `${q.method()} ${new URL(q.url()).pathname} ${String(q.postData() || "").replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{4}-\d\d-\d\dT[\d:.]+Z?|\d{10,}/gi, "#").slice(0, 500)}`;

/** Programmdateien der eigenen Seite, die beim Bedienen nachgeladen werden dürfen. */
const ENTWICKLUNG = /^\/(@vite\/|@id\/|@fs\/|@react-refresh$|_next\/static\/|node_modules\/)/;
const STATISCH = /\.(?:m?js|cjs|jsx|tsx?|css|scss|less|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|mp4|webm|mp3|ogg|wav|map|vue|svelte|wasm)$/i;
const API_PFAD = /^\/(api|graphql|rest|rpc|trpc|ajax|webhooks?)(\/|$)/i;
// Höchstens eine Versionsangabe (?v=3, ?v=1.2.0, ?t=1712345678, ?v=3f2a9c) und Angaben des Bündlers (?import,
// ?vue&type=style&index=0&lang.css): alles andere kann Daten mitschicken.
const VERSION = /^(?:(?:v|ver|version)=(?:\d+(?:\.\d+){0,3}|[0-9a-f]{6,})|t=\d{4,}|hash=[0-9a-f]{6,}|_=\d{6,})$/i;
const BUENDLER = /^(?:import|direct|raw|url|inline|worker|sharedworker|vue|svelte|astro|setup|module|used|scoped=[0-9a-f]+|type=(?:style|template|script)|index=\d{1,3}|lang(?:\.(?:css|scss|sass|less|styl|ts|js|tsx|jsx|pug|html))?(?:=(?:css|scss|sass|less|ts|js|tsx|jsx))?)$/i;
function programmDatei(u) {
  if (ENTWICKLUNG.test(u.pathname)) return true;
  if (!STATISCH.test(u.pathname) || API_PFAD.test(u.pathname)) return false;
  const teile = u.search.slice(1).split("&").filter(Boolean);
  return teile.every((p) => BUENDLER.test(p) || VERSION.test(p)) && teile.filter((p) => VERSION.test(p)).length <= 1;
}

/**
 * Eine frische Sitzung: Netzwächter scharf, Dialoge weg, Fenster und Downloads entschärft.
 * Während der Probe geht nur hinaus, was die Seite schon beim Laden geholt hat oder eine eigene Programmdatei ist;
 * alles andere (auch GET, Skript- und Bild-Aufrufe, fremde Server) bleibt hängen wie bei einem langsamen Server.
 */
async function sitzung(oeffnen, zaehler) {
  const s = await oeffnen();
  const page = s.page, ctx = page.context();
  const ab = async (grund) => {
    await Promise.resolve(s.schliessen ? s.schliessen() : ctx.close()).catch(() => {});
    throw Object.assign(new Error(grund), { fremd: true });
  };
  if (!probierbar(page.url())) await ab("Die Seite leitet auf eine fremde Adresse weiter; sie wird nicht bedient");
  // Anfragen eines Service Workers kann der Wächter nicht halten.
  if (ctx.serviceWorkers().length) await ab("Die Seite nutzt einen Service Worker; sie wird nicht bedient");
  const geladen = new Set(await page.evaluate(() => [location.href, ...performance.getEntriesByType("resource").map((e) => e.name)]).catch(() => []));
  const dialoge = [], alle = [];
  let gehalten = 0, anfragen = 0, ablenkungen = 0;
  page.on("dialog", (d) => { dialoge.push(d.message().slice(0, 80)); d.dismiss().catch(() => {}); });
  page.on("popup", (p) => { ablenkungen++; p.close().catch(() => {}); });
  page.on("download", (d) => { ablenkungen++; Promise.resolve(d.cancel?.()).catch(() => {}); });
  // Jüngere Routen laufen zuerst. Zurückgehaltenes bleibt unbeantwortet und erreicht den Server nie; so sperrt eine
  // gute App ihren Knopf, und kein abgebrochener Aufruf löst falsche Fehlerwege aus.
  await ctx.route("**/*", (r) => {
    const q = r.request();
    if (!s.waechter.an) return r.fallback();
    const art = q.resourceType(), url = q.url(), lesend = ["GET", "HEAD"].includes(q.method()), lokal = probierbar(url);
    const daten = ["fetch", "xhr", "eventsource"].includes(art);
    const programm = lokal && !daten && programmDatei(new URL(url));
    if (lesend && !q.isNavigationRequest() && art !== "ping" && (programm || geladen.has(url))) return r.fallback();
    gehalten++;
    // Als „Antwort nötig“ zählt, was die App zum Arbeiten braucht; Zählpixel und Beacons nicht.
    if (art !== "ping" && art !== "image" && (lokal || daten || art === "script" || art === "stylesheet")) anfragen++;
    // Zum Zählen: Schreibzugriffe an die eigene App (beim Löschen auch an fremde); fremde nur, wenn sie die Eingabe tragen.
    if (!lesend && art !== "ping") alle.push({ schluessel: anfrageSchluessel(q), inhalt: `${url} ${q.postData() || ""}`, eigen: lokal || q.method() === "DELETE" });
    // Angehaltene Navigation mit 204 beantworten: sonst wartet der Browser ewig und keine Probe kommt weiter.
    if (q.isNavigationRequest()) return r.fulfill({ status: 204 }).catch(() => {});
  });
  await page.evaluate(() => {
    window.print = () => {};
    try { Object.defineProperty(navigator, "share", { value: () => Promise.reject(new Error("blockiert")), configurable: true }); } catch { /* egal */ }
    // Downloads laufen am Netzwächter vorbei: gar nicht erst starten.
    const download = (a) => a?.hasAttribute?.("download");
    const klicken = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (download(this)) { window.__leifui_abfang = (window.__leifui_abfang || 0) + 1; return; } klicken.call(this); };
    window.addEventListener("click", (e) => { if (download(e.target?.closest?.("a"))) { e.preventDefault(); window.__leifui_abfang = (window.__leifui_abfang || 0) + 1; } }, true);
  }).catch(() => {});
  await page.evaluate(HELFER).catch(() => {});
  if (await s.waechter.scharf()) await ab("Die Seite nutzt einen Worker; sie wird nicht bedient");
  const schliessen = async () => { zaehler.blockiert += gehalten; await (s.schliessen ? s.schliessen() : ctx.close()).catch(() => {}); };
  return { page, dialoge, ablenkungen: () => ablenkungen, anfragen: () => anfragen, schreib: () => alle.filter((x) => x.eigen).map((x) => x.schluessel), gesendet: () => [...alle], schliessen };
}

const GEAENDERT = "Die Seite hat sich geändert; das ausgesuchte Element ist nicht mehr da";
/** Das ausgesuchte Element holen. Zeigt der Selektor inzwischen woandershin, wird nichts angetippt. */
async function greifen(page, selektor, merk) {
  const h = await page.$(selektor);
  if (!h || !(await h.evaluate((e, k) => window.__leifui_v.darf(e, k), merk))) throw new Error(GEAENDERT);
  return h;
}
/** Antippen; verdeckt oder außerhalb (breite Seite) per Skript – gefahrlos, weil nichts den Server erreicht. */
async function tippen(page, selektor, merk, skript = false) {
  const h = await greifen(page, selektor, merk);
  if (!skript) try { await h.click({ timeout: 1500 }); return h; } catch { /* per Skript */ }
  await h.evaluate((e) => e.click());
  return h;
}
const zustand = (page, wert = "") => page.evaluate((w) => window.__leifui_v.zustand(w), wert);
/** Nachsehen, bis die Seite reagiert hat oder die Zeit um ist: Meldungen kommen oft erst nach Sekundenbruchteilen. */
async function abwarten(page, reagiert, { erst = 400, max = 1800, wert = "" } = {}) {
  const bis = Date.now() + max;
  await page.waitForTimeout(erst);
  let n = await zustand(page, wert);
  while (Date.now() < bis && !(await reagiert(n))) { await page.waitForTimeout(150); n = await zustand(page, wert); }
  return n;
}
/** Fragt die Seite nach (Dialog, Frage mit „Abbrechen“) oder bietet sie Rückgängig an? */
const nachgefragt = (s, d0, vor) => (n) => s.dialoge.length > d0 || (n.dialog && !vor.dialog) || n.rueckgaengig > vor.rueckgaengig || unterschied(n.zeilen, vor.zeilen).some((z) => /abbrechen|cancel|wirklich|sicher|^nein\b/i.test(z));
/** Neu dazugekommene Einträge (mit Vielfachheit). */
const unterschied = (nach, vor) => { const rest = [...vor]; return nach.filter((x) => { const i = rest.indexOf(x); if (i >= 0) { rest.splice(i, 1); return false; } return true; }); };
const SERVER = "Die Eingabe geht an den Server; ob er sie prüft, ist hier nicht erkennbar";
// Technisches, das Menschen nichts sagt: Fehlercodes, undefined, NaN.
const TECHNIK = /\b(?:ERR|ERROR|EXC)[_-][A-Z0-9_]{2,}\b|\[object \w+\]|\bundefined\b|\bNaN\b|\bInvalid Date\b/;
// Sagt nicht, was falsch ist und was zu tun ist.
const VAGE = /^(ungültig|fehler|falsch|invalid|error|nicht erlaubt)\s*[.!]?$/i;
/** Steht in einem neuen „Eintrag“ eine Fehlermeldung, ist er eine Meldung und kein Eintrag. */
const istMeldung = (n) => (t) => n.fehler.some((f) => f.text && t.includes(f.text.slice(0, 30)));
const vage = (neu, b, selektor, nach) => [["vage-meldung", VAGE], ["technische-meldung", TECHNIK]].flatMap(([art, re]) => {
  const z = neu.find((x) => re.test(x));
  if (!z) return [];
  const m = nach?.fehler.find((f) => f.text === z) ?? nach?.fehler.find((f) => f.text.includes(z));
  return [erg(art, "befund", b, { text: z, selektor: m?.selektor ?? selektor, ...(m?.box ? { box: m.box } : {}) })];
});
// Was eine App per alert() meldet, ist ebenfalls eine Rückmeldung.
// „Wird gesendet …“ meldet, dass noch nichts fertig ist.
const FORTSCHRITT = /(…|\.\.\.)\s*$|^\s*wird\b|\bwird (noch )?(gesendet|gespeichert|geladen|verarbeitet|übertragen|erstellt|angelegt|gebucht|gelöscht)|bitte warten|please wait|\b(saving|sending|loading|uploading)\b/i;
const DIALOG_ERFOLG = /(?<!un)gespeichert|\berfolg|\bdanke|(?<!un)gesendet|angemeldet|(?<!aus)gebucht|hinzugefügt|erstellt|\bsaved\b|\bsuccess|\bthank|\bsent\b|\bbooked\b/i;
// „Nicht gespeichert“ oder „Du musst angemeldet sein“ sind Ablehnungen.
const DIALOG_NEIN = /\bnicht|\bkein|\bnot\b|cannot|\bcant\b|n[’']t\b|unable|unsuccessful|erfolglos|angemeldet sein|\b(erst|bitte)\b.{0,30}\banmelden|ein fehler|fehler beim|failed|fehlgeschlagen|abgelehnt/i;
const erfolgsDialog = (m) => DIALOG_ERFOLG.test(m) && !DIALOG_NEIN.test(m);
const DIALOG_AUSFUELLEN = /eintragen|\btrag\p{L}* .{0,60}\bein\b|vervollständig|unvollständig|füll|fehlt|fehlen|pflicht|eingeb|eingab|angeb|angab|erforderlich|nicht leer|\bgib\b|geben sie|wähl|ungültig|required|missing|(not|cannot|can't) be empty|\bfill\b|\benter\b|choose|select/iu;
// Anmeldung, Sitzung und Verbindung sind keine fehlenden Angaben.
const DIALOG_ANDERES = /meld\p{L}* (sie )?(sich|dich)\b|sich (zuerst |erst )?anmelden|einlog|eingeloggt|abgemeldet|sitzung|session|\blog ?in\b|\bsign ?in\b|verbindung|offline|connection|netzwerk|internet/iu;
const neue = (vor, nach, feld) => nach[feld].filter((x) => !vor[feld].some((v) => v.text === x.text));
const erg = (pruefung, status, b = {}, extra = {}) => ({ pruefung, status, text: extra.text ?? b.text ?? b.btnText ?? "", selektor: extra.selektor ?? b.selektor ?? b.btn ?? "", box: extra.box ?? b.box ?? null, ...extra });

/** Füllt Auswahl zuerst, dann Eingaben, dann Auswahllisten (deren Optionen oft vom Datum abhängen). */
async function ausfuellen(pl, b, { mail = MAIL_OK, datum = zukunft(), probe = "Probe", tel = "0301234567" } = {}) {
  // Versteckte Radios und Haken (eigene Chips) werden über ihr Label angeklickt.
  const griffe = new Map(await Promise.all(b.felder.map(async (f) => [f.sel, await pl.$(f.sel)])));
  for (const w of b.waehlbar ?? []) {
    const h = await greifen(pl, w.s, w.k).catch(() => null);
    if (h) await h.click({ timeout: 1000 }).catch(() => h.evaluate((e) => (e.labels?.[0] ?? e).click()).catch(() => {}));
  }
  // Das Ende liegt nach dem Anfang, sonst lehnt die App schon die Reihenfolge ab.
  const daten = b.felder.filter((f) => f.type === "date" && !f.geburt), enden = daten.filter((f) => ENDE_FELD.test(f.wofuer));
  const spaeter = enden.length === 1 ? enden[0] : daten.length === 2 ? daten[1] : null;
  for (const f of b.felder.filter((x) => x.tag !== "select")) {
    const loc = griffe.get(f.sel);
    if (!loc) continue;
    try {
      const wert = f.mail ? mail : f.type === "date" ? (f === spaeter ? tagDanach(datum) : datum) : f.menge ? "1" : f.zahl ? (/plz|zip|post/i.test(f.label) ? "12345" : "3") : f.type === "number" ? "3" : f.type === "tel" ? tel : f.type === "url" ? "https://beispiel.test" : f.haupt ? probe : "Probe";
      await loc.fill(wert, { timeout: 1500 });
    } catch { /* nicht ausfüllbar: die Probe läuft mit dem Rest weiter */ }
  }
  // Passt eine Zahl nicht zu min oder max, die Grenze nehmen.
  for (const f of b.felder.filter((x) => x.type === "number" || x.type === "range")) {
    const h = griffe.get(f.sel);
    const grenze = h ? await h.evaluate((e) => (e.validity.rangeUnderflow ? e.min : e.validity.rangeOverflow ? e.max : "")).catch(() => "") : "";
    if (grenze !== "") await h.fill(grenze, { timeout: 1500 }).catch(() => {});
  }
  for (const f of b.felder.filter((x) => x.tag === "select")) {
    const h = griffe.get(f.sel);
    const index = h ? await h.evaluate((e) => window.__leifui_v.ersteWahl(e)).catch(() => -1) : -1;
    if (index > 0) await h.selectOption({ index }, { timeout: 1500 }).catch(() => {});
  }
}

/** Klick wie ein Mensch; ist die Schaltfläche verdeckt, wird per Skript geklickt und das vermerkt. */
async function klick(pl, b, doppelt = false) {
  await pl.evaluate(([s, t]) => window.__leifui_v?.merkeZeilen(s, t), [b.btn, b.btnText]).catch(() => {});
  const k = await greifen(pl, b.btn, b.merk);
  let verdeckt = false;
  try { await k.click({ timeout: 2000 }); } catch { verdeckt = true; await k.evaluate((e) => e.click()); }
  // Doppeltipp: der zweite Klick kommt sofort, ohne auf „bereit“ zu warten; ein gesperrter Knopf ignoriert ihn.
  if (doppelt) {
    await pl.waitForTimeout(80);
    if (verdeckt) await k.evaluate((e) => e.isConnected && !window.__leifui_v.gesperrt(e) && e.click()).catch(() => {});
    else {
      // Derselbe Knopf, auch wenn er verrutscht oder neu gezeichnet ist. Liegt etwas darüber, wird nicht getippt.
      const punkt = await k.evaluate((knopf, [s, m]) => {
        const e = knopf.isConnected ? knopf : document.querySelector(s);
        if (!e || (e !== knopf && !window.__leifui_v.darf(e, m)) || window.__leifui_v.gesperrt(e)) return null;
        e.scrollIntoView({ block: "nearest", behavior: "instant" });
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, o = document.elementFromPoint(x, y);
        return o && e.contains(o) ? [x, y] : null;
      }, [b.btn, b.merk]).catch(() => null);
      if (punkt) await pl.mouse.click(...punkt);
    }
  }
  return verdeckt;
}

async function probeLeer(s, b) {
  const pl = s.page;
  // Vorbelegte Felder (Anzahl 1, heutiges Datum) sind keine leere Eingabe.
  if (!b.felder.some((f) => f.leer && ["text", "textarea", "email"].includes(f.type))) return erg("leer-absenden", "entfaellt", b);
  if (b.deaktiviert) return erg("leer-absenden", "nicht-moeglich", b, { grund: "Schaltfläche ist gesperrt" });
  const vor = await zustand(pl), anf = s.anfragen(), d0 = s.dialoge.length;
  const nativ = b.formular && !b.novalidate && b.btnTyp === "submit" && b.pflichtLeer;
  await klick(pl, b);
  const nach = await abwarten(pl, (n) => nativ || s.anfragen() > anf || s.dialoge.length > d0 || unterschied(n.zeilen, vor.zeilen).length > 0 || n.invalid > vor.invalid || n.ariaInvalid > vor.ariaInvalid || b.felder.some((f) => f.sel === n.fokus));
  if (nach.neueEingabeZeilen > 0) return erg("leer-absenden", "entfaellt", b);
  const neu = unterschied(nach.texte, vor.texte).filter((t) => !istMeldung(nach)(t));
  if (neu.length) return neu.some((t) => !/\p{L}/u.test(t))
    ? erg("leer-absenden", "befund", b, { beleg: { leerEintrag: true, felder: b.felder.length } })
    : erg("leer-absenden", "nicht-moeglich", b, { grund: "Legt einen Eintrag mit Vorgabetext an" });
  if (s.anfragen() > anf) return erg("leer-absenden", "nicht-moeglich", b, { grund: SERVER });
  if (s.dialoge.length > d0) {
    const meldungen = s.dialoge.slice(d0), leer = b.felder.filter((f) => f.leer);
    const verlangt = meldungen.some((m) => DIALOG_AUSFUELLEN.test(m) && !DIALOG_ANDERES.test(m) && !erfolgsDialog(m));
    const benannt = meldungen.some((m) => leer.some((f) => { const l = f.label.toLowerCase().replace(/[*:]/g, "").trim(); return l.length >= 3 && m.toLowerCase().includes(l.slice(0, 12)); }));
    const markiert = nach.invalid > vor.invalid || nach.ariaInvalid > vor.ariaInvalid || b.felder.some((f) => f.sel === nach.fokus) || unterschied(nach.zeilen, vor.zeilen).length > 0;
    const nurDialog = !nativ && verlangt && !benannt && !markiert && leer.length >= 2 ? [erg("nur-dialog", "befund", b, { text: meldungen[0] })] : [];
    return [erg("leer-absenden", "ok", b), ...vage(meldungen, b, ""), ...nurDialog];
  }
  // Rückmeldung: neuer Text, markiertes oder fokussiertes Feld, oder die Meldung des Browsers selbst.
  const zeilenNeu = unterschied(nach.zeilen, vor.zeilen);
  if (nativ || zeilenNeu.length || nach.invalid > vor.invalid || nach.ariaInvalid > vor.ariaInvalid || b.felder.some((f) => f.sel === nach.fokus)) return [erg("leer-absenden", "ok", b), ...vage(zeilenNeu, b, b.felder.find((f) => f.leer)?.sel, nach)];
  return erg("leer-absenden", "befund", b, { beleg: { rueckmeldung: "keine", felder: b.felder.length } });
}

async function probeEnter(s, b) {
  const pl = s.page;
  // Nur in einzeiligen Feldern: im Textfeld macht Enter richtigerweise eine neue Zeile.
  const feld = b.felder.find((f) => f.haupt && f.tag === "input");
  if (!feld) return null;
  const h = await pl.$(feld.sel);
  if (!h) return null;
  const p = P();
  await ausfuellen(pl, b, { probe: p });
  const gesperrt = await h.evaluate((e) => window.__leifui_v.tabuVorgabe(e));
  if (gesperrt) return erg("enter", "nicht-moeglich", b, { grund: `Enter würde „${gesperrt}“ auslösen` });
  const vor = await zustand(pl, p), anf0 = s.anfragen(), d0 = s.dialoge.length;
  await h.press("Enter", { timeout: 2000 });
  const wirkung = async (alt, d) => {
    const n = await zustand(pl, p);
    const geleert = (await pl.locator(feld.sel).first().inputValue({ timeout: 500 }).catch(() => "")) === "";
    return { n, ja: s.dialoge.length > d || n.eintraege > alt.eintraege || n.treffer.stellen > alt.treffer.stellen || unterschied(n.zeilen, alt.zeilen).length > 0 || s.anfragen() > anf0 || n.subs > alt.subs || geleert || Boolean(n.fokus && n.fokus !== feld.sel) };
  };
  // Bis zu 1,8 s auf eine Wirkung warten; manche App zeigt sie erst nach einer Animation.
  const spaeter = async (alt, d) => {
    const bis = Date.now() + 1800;
    await pl.waitForTimeout(500);
    let w = await wirkung(alt, d);
    while (Date.now() < bis && !w.ja) { await pl.waitForTimeout(150); w = await wirkung(alt, d); }
    return w;
  };
  const nachEnter = await spaeter(vor, d0);
  if (nachEnter.ja) return erg("enter", "ok", b);
  // Enter wirkungslos: funktioniert die Schaltfläche selbst?
  if (b.deaktiviert) return erg("enter", "nicht-moeglich", b, { grund: "Schaltfläche gesperrt" });
  const d1 = s.dialoge.length;
  await klick(pl, b);
  if ((await spaeter(nachEnter.n, d1)).ja) return erg("enter", "befund", b, { text: b.btnText, selektor: feld.sel, beleg: { knopfWirkt: true, feld: feld.label, knopf: b.btnText } });
  return erg("enter", "nicht-moeglich", b, { grund: "Weder Enter noch Schaltfläche zeigen eine Wirkung" });
}

/**
 * Gemeinsam für Mail und Datum: wird ein ungültiger Wert angenommen (Eintrag, Anfrage oder Bestätigung)?
 * „ok“ nur, wenn der Fehler abgewiesen wird oder die Meldung zum Feld passt. Meldet sich ein anderes Feld,
 * bleibt die Probe „nicht möglich“, statt einen Fehler zu behaupten oder zu verschweigen.
 */
async function probeFeldWert(s, b, feld, pruefung, wert, werte) {
  const pl = s.page;
  await ausfuellen(pl, b, werte);
  const p = werte.probe || "";
  const vor = await zustand(pl, p), anf = s.anfragen(), d0 = s.dialoge.length;
  await klick(pl, b);
  await pl.waitForTimeout(1100);
  const nach = await zustand(pl, p), dialoge = s.dialoge.slice(d0);
  if (s.anfragen() > anf) return erg(pruefung, "nicht-moeglich", b, { text: feld.label || b.btnText, selektor: feld.sel, grund: SERVER });
  // Angenommen heißt: Eintrag, Bestätigung oder der Probe-Wert steht neu da. Ein leeres Feld allein sagt nichts.
  const rest = await pl.locator(feld.sel).first().inputValue({ timeout: 500 }).catch(() => null);
  const neueEintraege = unterschied(nach.texte, vor.texte).filter((t) => !istMeldung(nach)(t));
  const angenommen = neueEintraege.length > 0 || neue(vor, nach, "erfolg").length > 0 || dialoge.some(erfolgsDialog) || nach.treffer.stellen > vor.treffer.stellen;
  const unklar = vage([...unterschied(nach.zeilen, vor.zeilen), ...dialoge], b, feld.sel, nach);
  if (unklar.length && !neueEintraege.length) return [erg(pruefung, "ok", b), ...unklar];
  const ariaNeu = nach.ariaInvalid > vor.ariaInvalid;
  const fehlerNeu = neue(vor, nach, "fehler");
  const kurz = (feld.label || "").toLowerCase().slice(0, 5);
  const bezug = pruefung === "ungueltige-mail" ? /mail/i : /datum|termin|vergangen|zukunft|heute|date|past|today/i;
  const dialogNennt = dialoge.some((m) => bezug.test(m) || (kurz.length >= 3 && m.toLowerCase().includes(kurz)));
  const feldMeldet = ariaNeu || dialogNennt || (kurz.length >= 3 && fehlerNeu.some((x) => x.text.toLowerCase().includes(kurz)));
  // Der Browser selbst weist das Feld ab (required, type=email …): das ist eine Rückmeldung am Feld.
  const nativ = rest !== null && await pl.locator(feld.sel).first().evaluate((e) => e.matches(":invalid"), undefined, { timeout: 500 }).catch(() => false);
  const b0 = { text: feld.label || b.btnText, selektor: feld.sel };
  // Nur ein Befund, wenn die Angabe ankommt und nichts sie beanstandet. Sonst ist die Probe nicht aussagekräftig.
  const leer = rest === null ? "Nach dem Abschicken ist das Feld weg" : rest === "" ? "Nach dem Abschicken ist das Feld leer" : "Abschicken ohne Wirkung";
  if (!angenommen) return feldMeldet || nativ ? erg(pruefung, "ok", b) : erg(pruefung, "nicht-moeglich", b, { ...b0, grund: dialoge.length ? `Die App meldet „${dialoge[0]}“; ob das Feld geprüft wird, ist nicht erkennbar` : `${leer}; ob das Feld geprüft wird, ist nicht erkennbar` });
  if (!fehlerNeu.length && !ariaNeu && !dialogNennt) return erg(pruefung, "befund", b, { ...b0, beleg: { wert, typ: feld.type, formular: b.formular, novalidate: b.novalidate } });
  if (feldMeldet) return erg(pruefung, "ok", b);
  return erg(pruefung, "nicht-moeglich", b, { ...b0, grund: `Angenommen, aber die Meldung „${fehlerNeu[0]?.text || ""}“ nennt das Feld nicht eindeutig` });
}

async function probeTelefon(s, b) {
  const tel = b.felder.find((f) => f.type === "tel");
  if (!tel) return null;
  const pl = s.page;
  await ausfuellen(pl, b, { tel: "abc", probe: P() });
  const vor = await zustand(pl), anf = s.anfragen(), d0 = s.dialoge.length;
  await klick(pl, b);
  await pl.waitForTimeout(1100);
  const nach = await zustand(pl);
  if (s.anfragen() > anf) return erg("ungueltige-telefon", "nicht-moeglich", b, { text: tel.label || b.btnText, selektor: tel.sel, grund: SERVER });
  const dialoge = s.dialoge.slice(d0), unklar = vage([...unterschied(nach.zeilen, vor.zeilen), ...dialoge], b, tel.sel, nach);
  const gemeldet = unklar.length || nach.ariaInvalid > vor.ariaInvalid || neue(vor, nach, "fehler").length || dialoge.some((m) => !erfolgsDialog(m)) || await pl.locator(tel.sel).first().evaluate((e) => e.matches(":invalid"), undefined, { timeout: 500 }).catch(() => false);
  if (!gemeldet) return erg("ungueltige-telefon", "nicht-moeglich", b, { text: tel.label || b.btnText, selektor: tel.sel, grund: "Keine Meldung zur Angabe „abc“; ob Buchstaben erlaubt sein sollen, ist nicht erkennbar" });
  return [erg("ungueltige-telefon", "ok", b), ...unklar];
}
async function probeMail(s, b) {
  const mail = b.felder.find((f) => f.mail);
  if (!mail) return null;
  return probeFeldWert(s, b, mail, "ungueltige-mail", MAIL_FALSCH, { mail: MAIL_FALSCH, probe: P() });
}

// Bei Rechnung, Kauf oder Schaden ist ein vergangenes Datum richtig: geprüft wird nur, was nach Zukunft klingt.
const DATUM_ZURUECK = /rechnung|beleg(?!ung)|quittung|(?<!wun)schein|(?<!vorver)kauf|eingang|ausgestellt|erstellt|bezahl|zahlung|gemeldet|eingereicht|schaden|unfall|vorfall|geburt|birth|eintritt|gründung|ausgabe|einnahme|anschaff|seit|gelesen|invoice|receipt|purchas|paid|issued|incident|expense|posted/i;
const DATUM_RUECKBLICK = /letzte|zuletzt|wareneingang|geliefert|erfolgt am|erledigt am|history|\blast\b(?![\s-]?minute)|previous/i;
// Auf der Seite zählen nur eindeutige Vorgänge, die Geschehenes festhalten.
const KOPF_ZURUECK = /(?<!be)rechnung|lieferschein|abrechnung|spesen|protokoll|bericht|nachweis|invoice|expense|report|wareneingang|zuletzt|history|letzte[nrs]? (buchung|termin|bestellung|besuch|einträge)|\b(last|previous) (visit|booking|order|appointment)/i;
const DATUM_VORAUS = /termin|abhol|liefer|zustell|reserv|anreise|abreise|wunsch|check-?in|check-?out|abflug|hinfahrt|rückfahrt|pickup|delivery|appointment|reservation|arrival|departure/i;
// „Buchen“ allein kann auch Stunden oder Geld buchen: es zählen nur eindeutige Reservierungen.
const BUCHUNG = /reservier|sprechstunde|appointment|reservation|buchungsanfrage|terminbuchung|terminanfrage|terminvereinbarung|jetzt buchen|(termin|zimmer|tisch|platz|kurs|fahrt|flug|raum)(?!\p{L}*(zeit|kosten|geld|pauschale))\p{L}*\s+(buchen|reservieren|vereinbaren|anfragen)|(buchen|vereinbaren) sie (einen |ihren )?termin|\bbook (a|an|now|your)\b/iu;
const BETRAG = /betrag|summe|konto|kosten|preis|iban|amount|price|total|€|\beur\b/i;

async function probeDatum(s, b) {
  const kandidaten = b.felder.filter((f) => f.type === "date" && !f.geburt && !f.min && !DATUM_ZURUECK.test(f.wofuer) && !DATUM_RUECKBLICK.test(f.wofuer));
  const d = kandidaten.find((f) => DATUM_VORAUS.test(f.wofuer)) ?? kandidaten[0];
  if (!d) return null;
  const kopf = await s.page.evaluate(() => `${document.title} ${[...document.querySelectorAll("h1")].map((h) => h.textContent).join(" ")}`).catch(() => "");
  if (KOPF_ZURUECK.test(kopf) || b.felder.some((f) => f !== d && f.type === "date" && /rechnung|invoice|beleg(?!ung)/i.test(f.wofuer))) return null;
  // Ein bloßes „Datum“ zählt nur in einem Buchungsformular ohne Geldbeträge.
  if (!DATUM_VORAUS.test(d.wofuer) && (!BUCHUNG.test(`${b.kontext} ${b.btnText} ${kopf}`) || b.felder.some((f) => BETRAG.test(f.wofuer)))) return null;
  return probeFeldWert(s, b, d, "vergangenes-datum", VERGANGEN, { datum: VERGANGEN, probe: P() });
}

/** Eine negative Menge darf nicht ankommen und nicht wortlos verschwinden. */
async function probeMenge(s, b) {
  const feld = b.felder.find((f) => f.menge);
  if (!feld) return null;
  const pl = s.page, p = P(), loc = pl.locator(feld.sel).first();
  await ausfuellen(pl, b, { probe: p });
  await loc.fill("-2", { timeout: 1500 }).catch(() => {});
  const b0 = { text: feld.label || b.btnText, selektor: feld.sel };
  // Ein gesperrter Knopf ist schon eine Rückmeldung.
  if (await pl.locator(b.btn).first().isDisabled({ timeout: 500 }).catch(() => false)) return erg("ungueltige-menge", "ok", b);
  const vor = await zustand(pl, p), anf = s.anfragen(), d0 = s.dialoge.length;
  await pl.evaluate(() => window.__leifui_v.beobachten());
  await klick(pl, b);
  const nach = await abwarten(pl, async (n) => s.anfragen() > anf || s.dialoge.length > d0 || n.ariaInvalid > vor.ariaInvalid || neue(vor, n, "fehler").length > 0 || unterschied(n.zeilen, vor.zeilen).length > 0 || (await loc.evaluate((e) => e.matches(":invalid"), undefined, { timeout: 500 }).catch(() => false)), { erst: 800, max: 2000, wert: p });
  const meldungen = s.dialoge.slice(d0);
  if (s.anfragen() > anf) return erg("ungueltige-menge", "nicht-moeglich", b, { ...b0, grund: SERVER });
  const nativ = await loc.evaluate((e) => e.matches(":invalid"), undefined, { timeout: 500 }).catch(() => false);
  const neu = [...unterschied(nach.zeilen, vor.zeilen), ...meldungen];
  const gemeldet = nativ || nach.ariaInvalid > vor.ariaInvalid || neue(vor, nach, "fehler").length > 0 || neu.some((t) => /menge|anzahl|mindestens|größer|positiv|minimum|invalid|ungültig/i.test(t));
  if (gemeldet) return erg("ungueltige-menge", "ok", b);
  if (neu.some((t) => /(^|[^\d])[-−]\s?2(?![\d.,])/.test(t))) return erg("ungueltige-menge", "befund", b, { ...b0, beleg: { wert: -2 } });
  // Gar keine Wirkung: Mit gültiger Menge muss sich etwas tun, sonst sagt die Probe nichts.
  const still = !neu.length && (await pl.evaluate(() => window.__leifui_v.mutationen())) === 0 && (await loc.inputValue({ timeout: 500 }).catch(() => "")) === "-2";
  if (still) {
    await loc.fill("1", { timeout: 1500 }).catch(() => {});
    const gueltig = await zustand(pl, p), d1 = s.dialoge.length;
    await pl.evaluate(() => window.__leifui_v.beobachten());
    await klick(pl, b);
    await pl.waitForTimeout(800);
    const wirkt = unterschied((await zustand(pl, p)).zeilen, gueltig.zeilen).length > 0 || (await pl.evaluate(() => window.__leifui_v.mutationen())) > 0 || s.anfragen() > anf || s.dialoge.length > d1;
    if (wirkt) return erg("ungueltige-menge", "befund", b, { text: b.btnText, selektor: feld.sel, beleg: { wert: -2, still: true } });
  }
  return erg("ungueltige-menge", "nicht-moeglich", b, { ...b0, grund: "Nach dem Abschicken ist nicht erkennbar, ob die Menge geprüft wird" });
}

/** Dieselbe Zeile, nur eine Nummer um eins höher als nach einfachem Tippen: die Aktion lief zweimal. */
export function zaehltHoch(einfach, doppelt) {
  for (const d of doppelt) {
    const a = d.split(/(\d+)/);
    for (const e of einfach) {
      const x = e.split(/(\d+)/);
      if (a.length !== x.length) continue;
      const i = a.findIndex((t, k) => t !== x[k]);
      if (i < 0 || i % 2 === 0 || a.some((t, k) => k !== i && t !== x[k]) || Number(a[i]) !== Number(x[i]) + 1) continue;
      // Uhrzeiten, Daten, Kommazahlen und Fortschritt in Prozent zählen anders.
      if ((i >= 3 && /^[:.,]$/.test(a[i - 1])) || (i + 2 < a.length && /^[:.,]$/.test(a[i + 1])) || /^\s*%/.test(a[i + 1])) continue;
      // Zeitangaben („vor 3 Sekunden“, „seit 5 Minuten“, „noch 4 s“) zählen von selbst hoch.
      if (/(^|\s)(vor|seit|in|noch)\s*$/i.test(a.slice(0, i).join("")) || /^\s*(s|sek\.?|sekunden?|min\.?|minuten?|std\.?|stunden?|h|tag(e|en)?|uhr|seconds?|minutes?|hours?|days?)(?![\p{L}])/iu.test(a[i + 1])) continue;
      return d;
    }
  }
  return "";
}
// Zähl- und Statistik-Aufrufe: zweimal gesendet heißt nicht zweimal gespeichert.
const TELEMETRIE = /\/(analytics|telemetry|beacon|collect|clicks?|klicks?|pageview)(?=[/?.\s]|$)|"(klick|click|pageview)"\s*:|"(event|type|action)"\s*:\s*"(click|tap|pageview)"|pageview/i;
const hoechsteZahl = (liste) => Math.max(0, ...liste.map((k) => liste.filter((x) => x === k).length));

/** Was ein Tippen (oder Doppeltipp) auslöst: Schreibzugriffe, neue Einträge, neue Zeilen. */
async function tippWirkung(s, b, p, doppelt) {
  const pl = s.page;
  await ausfuellen(pl, b, { probe: p });
  const vor = await zustand(pl, p), w0 = s.gesendet().length, d0 = s.dialoge.length;
  await klick(pl, b, doppelt);
  await pl.waitForTimeout(1100);
  const nach = await zustand(pl, p), roh = s.gesendet().slice(w0), neu = unterschied(nach.texte, vor.texte);
  // Gezählt wird, was die Eingabe trägt, nach Methode und Pfad (der Inhalt kann Zeitstempel tragen). Trägt nichts sie,
  // alles an die eigene App außer Statistik – außer es erscheint genau ein Eintrag.
  const mitEingabe = roh.filter((r) => r.inhalt.toLowerCase().includes(p.toLowerCase()));
  const echte = roh.filter((r) => r.eigen && !TELEMETRIE.test(r.inhalt));
  const einEintrag = nach.treffer.stellen > vor.treffer.stellen && nach.treffer.doppelt < 2;
  const zaehlt = mitEingabe.length ? mitEingabe.map((r) => r.schluessel.split(" ", 2).join(" ")) : einEintrag ? [] : echte.map((r) => r.schluessel);
  const meldungen = s.dialoge.slice(d0);
  return {
    anfragen: hoechsteZahl(zaehlt), gesendet: Boolean(mitEingabe.length || echte.length),
    doppelt: nach.treffer.doppelt, neuDoppelt: !nach.treffer.stellen && new Set(neu).size < neu.length,
    neu: neu.length, stellen: nach.treffer.stellen > vor.treffer.stellen, leerZeile: nach.neueEingabeZeilen > 0,
    zeilen: [...unterschied(nach.zeilen, vor.zeilen), ...meldungen], meldungen,
  };
}

async function probeDoppel(s, b, nochmal) {
  if (/korb|einkaufswagen|\b(cart|basket|bag)\b/i.test(b.btnText)) return erg("doppelklick", "entfaellt", b);
  if (b.deaktiviert) return erg("doppelklick", "nicht-moeglich", b, { grund: "Schaltfläche gesperrt" });
  const p = P();
  const zwei = await tippWirkung(s, b, p, true);
  if (zwei.leerZeile) return erg("doppelklick", "entfaellt", b);
  const verdacht = zwei.anfragen >= 2 || zwei.doppelt >= 2 || zwei.neuDoppelt;
  // Nummern, die nur beim Doppeltipp hochzählen (Buchung 1002 statt 1001), zeigen sich erst im Vergleich.
  const zahlen = !zwei.gesendet && zwei.zeilen.some((z) => /\d/.test(z.split(p).join("")));
  if (verdacht || zahlen) {
    // Zum Vergleich in frischer Sitzung einmal tippen: nur was der zweite Tipp dazubringt, zählt.
    const eins = nochmal ? await nochmal((s1, b1) => tippWirkung(s1, b1, p, false)).catch(() => null) : null;
    if (!eins) {
      if (verdacht) return erg("doppelklick", "nicht-moeglich", b, { grund: "Vergleich mit einmaligem Tippen nicht möglich" });
    } else {
      const anfragen = zwei.anfragen >= 2 && zwei.anfragen > eins.anfragen ? zwei.anfragen : 0;
      const doppelt = zwei.doppelt >= 2 && zwei.doppelt > eins.doppelt ? zwei.doppelt : 0;
      if (anfragen || doppelt || (zwei.neuDoppelt && !eins.neuDoppelt)) return erg("doppelklick", "befund", b, { beleg: { anfragen, doppelt } });
      const nummer = zahlen && !eins.gesendet ? zaehltHoch(eins.zeilen, zwei.zeilen.filter((z) => /\d/.test(z))) : "";
      if (nummer) return erg("doppelklick", "befund", b, { beleg: { nummer } });
    }
  }
  if (zwei.gesendet || zwei.stellen || zwei.neu) return erg("doppelklick", "ok", b);
  const meldung = zwei.meldungen.find((m) => !erfolgsDialog(m));
  return erg("doppelklick", "nicht-moeglich", b, { grund: meldung ? `Die App meldet „${meldung}“` : "Weder ein neuer Eintrag noch eine Anfrage zum Zählen" });
}

async function probeErfolg(s, b) {
  const pl = s.page;
  const werte = () => pl.evaluate((f) => f.map((x) => document.querySelector(x)?.value ?? null), b.felder.map((f) => f.sel));
  const anfang = await zustand(pl);
  await ausfuellen(pl, b, { probe: P() });
  // Bleibt ein Pflichtfeld leer (z. B. eine Zahlungsart, die nicht gewählt wird), zeigt nur der Browser eine Blase.
  const offen = await pl.locator(b.btn).first().evaluate((k) => { const f = k.form ?? k.closest("form"); if (!f || k.type !== "submit" || f.noValidate || k.formNoValidate) return ""; const u = [...f.elements].filter((e) => e.willValidate && !e.validity.valid); return u.length ? (u.some((e) => e.validity.valueMissing) ? "Ein Pflichtfeld bleibt leer" : "Ein Feld passt nicht zur Vorgabe (min, max oder Muster)") : ""; }, undefined, { timeout: 500 }).catch(() => "");
  if (offen) return erg("erfolg-ungesehen", "nicht-moeglich", b, { grund: `${offen}, das Formular lässt sich so nicht abschicken` });
  const vor = await zustand(pl), anf = s.anfragen(), d0 = s.dialoge.length, ab = s.ablenkungen(), adresse = pl.url(), eingaben = await werte();
  await pl.evaluate(() => window.__leifui_v.beobachten());
  await klick(pl, b);
  const meldungen = (n) => neue(vor, n, "erfolg").filter((m) => (m.live || !m.inListe) && !FORTSCHRITT.test(m.text));
  const nach = await abwarten(pl, (n) => meldungen(n).length > 0 || s.dialoge.length > d0 || s.anfragen() > anf || unterschied(n.zeilen, vor.zeilen).some((z) => TECHNIK.test(z)), { erst: 1100, max: 2600 });
  const dialoge = s.dialoge.slice(d0);
  const technik = vage(unterschied(nach.zeilen, vor.zeilen), b, "", nach).filter((x) => x.pruefung === "technische-meldung");
  if (technik.length) return technik;
  // Ein alert() ist immer zu sehen.
  if (dialoge.some(erfolgsDialog)) return erg("erfolg-ungesehen", "ok", b);
  const meld = meldungen(nach);
  if (!meld.length) {
    // Gar nichts passiert: weder im Dokument noch in den Feldern, keine Anfrage, kein Dialog, kein Fenster, kein Download.
    // Wurde schon beim Tippen bestätigt (automatisches Speichern), bleibt die Probe offen.
    const still = /speicher|\bsichern\b|\bsave\b|übernehm/i.test(b.btnText) && !/pdf|datei|download|herunterladen|export|bild|foto|drucken|teilen|kopie/i.test(b.btnText)
      && !neue(anfang, vor, "erfolg").length && !dialoge.length && s.anfragen() === anf && s.ablenkungen() === ab && pl.url() === adresse
      && (await pl.evaluate(() => window.__leifui_v.mutationen())) === 0 && JSON.stringify(await werte()) === JSON.stringify(eingaben);
    if (still) return erg("erfolg-ungesehen", "befund", b, { beleg: { meldung: null } });
    return erg("erfolg-ungesehen", "nicht-moeglich", b, { grund: s.anfragen() > anf ? "Die Erfolgsmeldung hängt von der Antwort des Servers ab" : dialoge.length ? `Die App meldet „${dialoge[0]}“` : `Nach ${b.btnText ? `„${b.btnText}“` : "dem Klick"} kam keine Meldung, deren Sichtbarkeit sich prüfen ließe` });
  }
  const m = meld[0];
  const sicht = m.imBild || m.live || m.fokus ? erg("erfolg-ungesehen", "ok", b) : erg("erfolg-ungesehen", "befund", b, { text: m.text, box: m.box, selektor: "", beleg: { meldung: m.text } });
  // Angesagt wird nur, was in einem Live-Bereich oder Dialog steht oder den Fokus bekommt.
  if (pl.url() !== adresse || meld.some((x) => x.live || x.fokus || x.inDialog)) return sicht;
  return [sicht, erg("erfolg-stumm", "befund", b, { text: m.text, box: m.box, selektor: m.selektor, beleg: { meldung: m.text } })];
}

/** Massenlöschung: ohne Rückfrage, und während die Anfragen abgebrochen sind. */
async function probeBulk(oeffnen, zaehler) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    let ziel = await s.page.evaluate(() => window.__leifui_v.bulk());
    // Steht die Aktion hinter einem Reiter, zuerst die Reiter durchsehen (Reiter-Klick ist kein Löschen).
    // Ein gesperrtes Massenlöschen vorne zählt dabei nicht.
    if (!ziel || ziel.gesperrt) {
      const tabs = (await s.page.evaluate(() => window.__leifui_v.reiter())).tabs.slice(0, 5);
      for (const t of tabs) {
        await tippen(s.page, t.selektor, t.merk).catch(() => {});
        await s.page.waitForTimeout(200);
        const z = await s.page.evaluate(() => window.__leifui_v.bulk());
        if (z && !z.gesperrt) { ziel = z; break; }
        ziel ??= z;
      }
    }
    if (!ziel) return null;
    if (ziel.gesperrt) return erg("alles-loeschen", "nicht-moeglich", ziel, { grund: `„${ziel.text}“ betrifft Zahlung, Bestellung, Abo, Abmeldung oder Veröffentlichung und wird nicht angetippt` });
    let vor = await zustand(s.page);
    if (!vor.eintraege) {
      // Leere Liste: zuerst einen Probe-Eintrag anlegen, sonst gibt es nichts zu löschen.
      const b = (await s.page.evaluate(() => window.__leifui_v.bereiche()))[0];
      if (b && !b.deaktiviert && b.felder.some((f) => f.haupt)) {
        await ausfuellen(s.page, b, { probe: P() });
        await klick(s.page, b).catch(() => {});
        await s.page.waitForTimeout(500);
        vor = await zustand(s.page);
        // Der neue Eintrag kann Selektoren verschoben haben.
        const z = await s.page.evaluate(() => window.__leifui_v.bulk());
        if (z && !z.gesperrt) ziel = z;
      }
    }
    const anf = s.anfragen(), w0 = s.schreib().length, d0 = s.dialoge.length, gefragt = nachgefragt(s, d0, vor);
    await tippen(s.page, ziel.selektor, ziel.merk);
    const nach = await abwarten(s.page, gefragt, { erst: 500, max: 1500 });
    if (gefragt(nach)) return erg("alles-loeschen", "ok", ziel, { beleg: nach.rueckgaengig > vor.rueckgaengig ? { rueckgaengig: true } : { rueckfrage: true } });
    const weg = vor.zeilen.filter((z) => !nach.zeilen.includes(z) && z !== ziel.text).length;
    const entfernt = vor.eintraege ? vor.eintraege - nach.eintraege : weg >= 2 ? weg : 0;
    // Nur ein Schreibzugriff ist eine Löschanfrage; ein Abruf kann die Rückfrage selbst sein.
    const geschrieben = s.schreib().length > w0;
    const meldung = neue(vor, nach, "erfolg").length > 0;
    if (geschrieben || entfernt > 0 || meldung) {
      const aus = [erg("alles-loeschen", "befund", ziel, { beleg: { entfernt, anfrage: geschrieben, meldung } })];
      // Jetzt ist die Liste leer: Sagt die App, was hier stehen würde?
      if (vor.eintraege && !nach.eintraege) aus.push(erg("liste-leer", neue(vor, nach, "leer").length || unterschied(nach.zeilen, vor.zeilen).some((z) => z !== ziel.text) ? "ok" : "befund", ziel));
      return aus;
    }
    if (s.anfragen() > anf) return erg("alles-loeschen", "nicht-moeglich", ziel, { grund: "Nach dem Klick wurde etwas abgerufen, das die Probe zurückhält (vielleicht die Rückfrage)" });
    return erg("alles-loeschen", "nicht-moeglich", ziel, { grund: "Klick zeigte keine sichtbare Wirkung" });
  } finally { await s.schliessen(); }
}

/** Vorbelegtes Pflichtfeld leeren und speichern: Zeigt die App den Fehler nur durch Farbe? */
async function probeFarbe(s, b) {
  const feld = b.felder.find((f) => f.haupt && !f.leer);
  if (!feld || b.deaktiviert || !/speicher|\bsichern\b|\bsave\b|übernehm/i.test(b.btnText)) return null;
  const pl = s.page, loc = pl.locator(feld.sel).first();
  const ohneFokus = async () => { await pl.evaluate(() => document.activeElement?.blur?.()); await pl.waitForTimeout(250); };
  const aussehen = () => loc.evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopColor, c.borderBottomColor, c.borderLeftColor, c.borderTopWidth, c.outlineColor, c.outlineStyle, c.boxShadow, c.backgroundColor].join("|"); }, undefined, { timeout: 500 });
  await loc.fill("", { timeout: 1500 });
  await ohneFokus();
  const vor = await zustand(pl), davor = await aussehen(), anf = s.anfragen(), d0 = s.dialoge.length;
  await klick(pl, b);
  await abwarten(pl, (n) => s.anfragen() > anf || s.dialoge.length > d0 || unterschied(n.zeilen, vor.zeilen).length > 0, { erst: 500 });
  const nativ = await loc.evaluate((e) => Boolean(e.form && !e.form.noValidate && e.matches(":invalid")), undefined, { timeout: 500 }).catch(() => true);
  await ohneFokus();
  const nach = await zustand(pl), b0 = { text: feld.label || b.btnText, selektor: feld.sel };
  if (s.anfragen() > anf) return erg("nur-farbe", "nicht-moeglich", b, { ...b0, grund: SERVER });
  if (nativ || s.dialoge.length > d0 || unterschied(nach.zeilen, vor.zeilen).length || (await loc.inputValue({ timeout: 500 }).catch(() => "?")) !== "") return erg("nur-farbe", "ok", b);
  // Unverändert heißt meist: das Feld ist freiwillig.
  if ((await aussehen()) === davor) return null;
  return erg("nur-farbe", "befund", b, { ...b0, beleg: {} });
}

/** Suche nach etwas, das es nicht gibt: Sagt die App, dass nichts gefunden wurde? */
async function probeSuche(oeffnen, zaehler) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    const feld = await s.page.evaluate(() => window.__leifui_v.suche());
    if (!feld) return null;
    const vor = await zustand(s.page);
    if (vor.eintraege < 2) return null;
    const anf = s.anfragen(), wort = "zzqx-nichts";
    await s.page.locator(feld.selektor).first().fill(wort, { timeout: 1500 });
    const neuerHinweis = (n) => unterschied(n.zeilen, vor.zeilen).some((z) => !z.includes(wort));
    const nach = await abwarten(s.page, (n) => s.anfragen() > anf || (n.eintraege === 0 && neuerHinweis(n)), { erst: 500, max: 1600 });
    if (s.anfragen() > anf) return erg("suche-leer", "nicht-moeglich", feld, { grund: "Die Suche lädt Daten vom Server" });
    if (nach.eintraege > 0) return erg("suche-leer", "nicht-moeglich", feld, { grund: "Die Suche filtert die Liste nicht beim Tippen" });
    const hinweis = neuerHinweis(nach);
    return erg("suche-leer", hinweis ? "ok" : "befund", feld, hinweis ? {} : { beleg: { leer: true } });
  } finally { await s.schliessen(); }
}

/** Einen Eintrag löschen (mit zurückgehaltenen Anfragen): gibt es Rückfrage oder Rückgängig? */
async function probeEinzel(oeffnen, zaehler) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    const z = await s.page.evaluate(() => window.__leifui_v.einzel());
    if (!z) return null;
    const vor = await zustand(s.page), d0 = s.dialoge.length, gefragt = nachgefragt(s, d0, vor);
    await tippen(s.page, z.selektor, z.merk);
    const nach = await abwarten(s.page, gefragt, { erst: 500, max: 1500 });
    if (gefragt(nach)) return erg("einzel-loeschen", "ok", z);
    if (nach.eintraege < vor.eintraege) return erg("einzel-loeschen", "befund", z, { beleg: {} });
    return erg("einzel-loeschen", "nicht-moeglich", z, { grund: "Klick zeigte keine sichtbare Wirkung" });
  } finally { await s.schliessen(); }
}

async function mitBereich(oeffnen, zaehler, ziel, probe) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    if (ziel.oeffner) await formularOeffnen(s.page, ziel.oeffner);

    const b = (await s.page.evaluate(() => window.__leifui_v.bereiche()))[ziel.index];
    if (!b) return null;
    const r = await probe(s, b, (f) => mitBereich(oeffnen, zaehler, ziel, f));
    // Was die App nach dem Bedienen sagt, zählt für die Anrede mit.
    for (const t of await s.page.evaluate(() => window.__leifui_v?.oberflaeche() ?? []).catch(() => [])) zaehler.texte.add(t);
    return r;
  } finally { await s.schliessen(); }
}

async function formularOeffnen(page, { selektor, merk }) {
  await tippen(page, selektor, merk).catch(() => {});
  await page.waitForTimeout(300);
}

/** Wo gespeichert wird: sichtbare Formulare, sonst die hinter „+“ oder „Neu“. */
async function eingabeZiele(oeffnen, zaehler, max, ziele = []) {
  const s = await sitzung(oeffnen, zaehler);
  let bereiche = [], oeffner = [];
  try {
    bereiche = await s.page.evaluate(() => window.__leifui_v.bereiche());
    if (!bereiche.length) oeffner = await s.page.evaluate(() => window.__leifui_v.oeffner());
  } finally { await s.schliessen(); }
  ziele.push(...bereiche.slice(0, max).map((b, index) => ({ index, b })));
  for (const k of oeffner) {
    if (ziele.length >= max) break;
    const t = await sitzung(oeffnen, zaehler);
    try {
      await formularOeffnen(t.page, k);
      const [b] = await t.page.evaluate(() => window.__leifui_v.bereiche());
      if (b) ziele.push({ oeffner: k, index: 0, b });
    } finally { await t.schliessen(); }
  }
  return { gesucht: oeffner.length };
}

/** Wenige Treffer abhaken: Bleibt die Ansicht danach leer und ohne Hinweis? */
async function abhakenLeert(s, stand, anf) {
  if (!stand.eintraege || stand.eintraege > 3) return false;
  const vorlage = (z) => z.replace(/\d+/g, "#");
  for (let i = 0; i < 3 && stand.eintraege > 0; i++) {
    const haken = await s.page.evaluate(() => window.__leifui_v.haken());
    if (!haken) return false;
    await tippen(s.page, haken.selektor, haken.merk);
    const jetzt = await abwarten(s.page, (n) => n.eintraege < stand.eintraege || s.anfragen() > anf, { erst: 300, max: 900 });
    if (jetzt.eintraege >= stand.eintraege || s.anfragen() > anf) return false;
    if (jetzt.eintraege === 0) {
      // Zähler, die nur ihre Zahl ändern, sind kein Hinweis; eine „0“ (z. B. „0 erledigt“) schon.
      const neu = unterschied(jetzt.zeilen, stand.zeilen).filter((z) => /\b0\b/.test(z) || !stand.zeilen.some((v) => vorlage(v) === vorlage(z)));
      return !neu.length && !neue(stand, jetzt, "leer").length;
    }
    stand = jetzt;
  }
  return false;
}
async function probeFilter(oeffnen, zaehler, out = []) {
  const s0 = await sitzung(oeffnen, zaehler);
  let filter = [];
  try { filter = await s0.page.evaluate(() => window.__leifui_v.filter()); } finally { await s0.schliessen(); }
  for (const f of filter) {
    const s = await sitzung(oeffnen, zaehler);
    try {
      const vor = await zustand(s.page);
      if (vor.eintraege === 0) { out.push(erg("filter-leer", "nicht-moeglich", f, { grund: "Keine Listeneinträge zum Filtern erkannt" })); continue; }
      const anf = s.anfragen();
      await tippen(s.page, f.selektor, f.merk);
      const nach = await abwarten(s.page, (n) => s.anfragen() > anf || (n.eintraege > 0 && n.eintraege !== vor.eintraege) || neue(vor, n, "leer").length > 0, { erst: 300, max: 1100 });
      const b = { text: f.text, selektor: f.selektor };
      if (s.anfragen() > anf) { out.push(erg("filter-leer", "nicht-moeglich", b, { grund: "Der Filter lädt Daten vom Server" })); continue; }
      // Nur ein Hinweis, der nach dem Filtern neu erscheint, zählt.
      const hinweis = neue(vor, nach, "leer").length > 0 || unterschied(nach.zeilen, vor.zeilen).some((z) => z !== f.text);
      if (nach.eintraege === 0 && !hinweis) out.push(erg("filter-leer", "befund", b, { beleg: { leer: true } }));
      else out.push(await abhakenLeert(s, nach, anf) ? erg("filter-leer", "befund", b, { beleg: { abgehakt: true } }) : erg("filter-leer", "ok", b));
    } catch (e) { out.push(erg("filter-leer", "nicht-moeglich", f, { grund: fehlerText(e) })); }
    finally { await s.schliessen(); }
  }
  return out;
}

async function probeReiter(oeffnen, zaehler) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    const lies = () => s.page.evaluate(() => window.__leifui_v.reiter());
    let r = await lies();
    if (r.tabs.length < 2) {
      // Reiter erscheinen oft erst, wenn ein Eintrag offen ist. Per Skript angetippt, damit kein Knopf darin getroffen wird.
      const z = await s.page.evaluate(() => window.__leifui_v.eintrag());
      if (!z) return null;
      await tippen(s.page, z.selektor, z.merk, true).catch(() => {});
      await s.page.waitForTimeout(250);
      r = await lies();
    }
    for (const t of r.tabs.slice(0, 4)) {
      if (r.feld || r.tabs.length < 2) break;
      await tippen(s.page, t.selektor, t.merk).catch(() => {});
      await s.page.waitForTimeout(250);
      const n = await lies();
      if (n.feld) r = { ...n, tabs: n.tabs.map((x) => ({ ...x, gewaehlt: x.selektor === t.selektor })) };
    }
    if (r.tabs.length < 2 || !r.feld) return null;
    const p = P();
    const urspr = r.tabs.find((t) => t.gewaehlt) || r.tabs[0];
    const anderer = r.tabs.find((t) => t !== urspr);
    await s.page.locator(r.feld).first().fill(p, { timeout: 1500 });
    const anf = s.anfragen();
    await tippen(s.page, anderer.selektor, anderer.merk);
    await s.page.waitForTimeout(250);
    await tippen(s.page, urspr.selektor, urspr.merk);
    let da = false;
    for (const bis = Date.now() + 1000; !da && Date.now() < bis;) {
      await s.page.waitForTimeout(250);
      da = await s.page.evaluate((w) => [...document.querySelectorAll("input,textarea")].some((i) => i.value === w), p);
    }
    const b = { text: r.feldText, selektor: r.feld, box: r.feldBox };
    if (!da && s.anfragen() > anf) return erg("eingabe-verloren", "nicht-moeglich", b, { grund: "Der Reiter lädt Daten vom Server" });
    return da ? erg("eingabe-verloren", "ok", b) : erg("eingabe-verloren", "befund", b, { beleg: { wert: p } });
  } catch (e) { return erg("eingabe-verloren", "nicht-moeglich", {}, { grund: fehlerText(e) }); }
  finally { await s.schliessen(); }
}

/** Die erste Seitenleiste (Warenkorb, Menü, Filter) öffnen und ansehen. */
async function probeSchublade(oeffnen, zaehler) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    for (const knopf of await s.page.evaluate(() => window.__leifui_v.schubladenKnopf())) {
      await s.page.evaluate(() => window.__leifui_v.merken());
      const anf = s.anfragen();
      await tippen(s.page, knopf.selektor, knopf.merk, true).catch(() => {});
      await s.page.waitForTimeout(500);
      const r = await s.page.evaluate((w) => window.__leifui_v.schublade(w), knopf.warenkorb);
      if (r) return { knopf, ...r, leererWarenkorb: r.leererWarenkorb && s.anfragen() === anf };
    }
    return null;
  } finally { await s.schliessen(); }
}

/** Was erst hinter einem Reiter steht, wird dort gelesen. */
async function probeDahinter(oeffnen, zaehler) {
  const s = await sitzung(oeffnen, zaehler);
  try {
    const { tabs } = await s.page.evaluate(() => window.__leifui_v.reiter());
    if (tabs.length < 2) return null;
    const aus = { tastatur: [], namenlos: [], plural: [], technik: [], abgeschnitten: [], schalter: [], gruppen: [], oberflaeche: [] };
    for (const t of tabs.filter((x) => !x.gewaehlt).slice(0, 4)) {
      await tippen(s.page, t.selektor, t.merk, true).catch(() => {});
      await s.page.waitForTimeout(250);
      const r = await s.page.evaluate(() => window.__leifui_v.statisch());
      for (const k of Object.keys(aus)) aus[k].push(...r[k]);
    }
    return aus;
  } finally { await s.schliessen(); }
}

const KAPUTT = "Eine Programmdatei der Seite ließ sich während der Probe nicht laden";

/**
 * Bedient die Seite. Jede Probe läuft in einem frischen Kontext; zwei Eingabebereiche höchstens.
 * @param {() => Promise<{ page, waechter, schliessen? }>} oeffnen
 * @param {string} url  nur lokale Adressen werden bedient
 * @returns {{ proben: object[], nichtMoeglich: object[], blockiert: number, grund?: string }}
 */
export async function verhaltenProben(oeffnen, url, { gesamtMs = 60000, probeMs = 8000, bereicheMax = 2 } = {}) {
  const ende = Date.now() + gesamtMs;
  const aus = { proben: [], nichtMoeglich: [], blockiert: 0 };
  if (!probierbar(url)) return { ...aus, grund: "nur auf lokalen Seiten" };
  const zaehler = { blockiert: 0, texte: new Set() };
  // Jede Probe bekommt ihre eigene Öffnen-Funktion: nach einem Zeitlimit kann sie nichts mehr öffnen oder anklicken.
  const lauf = async (name, f, dauer = probeMs) => {
    if (aus.grund) return;
    const rest = ende - Date.now();
    if (rest <= 0) { aus.nichtMoeglich.push({ pruefung: name, grund: "Zeitbudget aufgebraucht", abbruch: true }); return; }
    const marke = { tot: false, offen: [] };
    const eigen = async () => {
      if (marke.tot) throw new Error("abgebrochen");
      const s = await oeffnen();
      if (marke.tot) { await Promise.resolve(s.schliessen?.()).catch(() => {}); throw new Error("abgebrochen"); }
      marke.offen.push(s);
      return s;
    };
    let t;
    // Proben mit mehreren Sitzungen legen Fertiges hier ab: ein Zeitlimit verwirft es nicht.
    const teil = [];
    const uebernehmen = (liste) => {
      const kaputt = marke.offen.some((s) => s.waechter?.gescheitert);
      for (const x of liste) if (x) {
        // Was hinter Reitern und Schubladen gelesen wurde, zählt ebenfalls nur bei geladener Seite.
        if (x.dahinter) {
          if (kaputt) aus.nichtMoeglich.push({ pruefung: name, grund: KAPUTT, abbruch: true });
          else for (const [k, v] of Object.entries(x.dahinter)) (aus.dahinter ??= {})[k] = [...(aus.dahinter[k] ?? []), ...v];
          continue;
        }
        aus.proben.push(kaputt && x.status === "befund" ? { ...x, status: "nicht-moeglich", grund: KAPUTT, abbruch: true } : x);
      }
    };
    const grund = rest < dauer ? "Zeitbudget aufgebraucht" : "Zeitlimit der Probe erreicht";
    const schliessen = () => Promise.race([Promise.all(marke.offen.map((s) => Promise.resolve(s.schliessen?.()).catch(() => {}))), new Promise((r) => setTimeout(r, 3000).unref?.())]);
    try {
      const r = await Promise.race([f(eigen, teil), new Promise((_, rej) => { t = setTimeout(() => rej(new Error(grund)), Math.min(dauer, rest)); })]);
      uebernehmen([].concat(r ?? []));
    } catch (e) {
      marke.tot = true;
      const fertig = [...teil];
      await schliessen();
      if (e.fremd) aus.grund = e.message;
      else { uebernehmen(fertig); aus.nichtMoeglich.push({ pruefung: name, grund: fehlerText(e), abbruch: true }); }
    } finally { clearTimeout(t); }
  };
  await lauf("alles-loeschen", (o) => probeBulk(o, zaehler));
  await lauf("einzel-loeschen", (o) => probeEinzel(o, zaehler));
  // Die Liste füllt sich unterwegs: was bis zu einem Zeitlimit gefunden ist, wird probiert.
  const ziele = [];
  await lauf("eingabe-bereiche", async (o) => {
    const r = await eingabeZiele(o, zaehler, bereicheMax, ziele);
    if (!ziele.length) aus.nichtMoeglich.push({ pruefung: "eingabe-bereiche", grund: r.gesucht ? "Kein Formular gefunden, auch nicht hinter „+“ oder „Neu“" : "keine Schaltfläche zum Speichern oder Hinzufügen mit Eingabefeld gefunden" });
    return null;
  }, 2 * probeMs);
  // Felder, die hinter „+“ oder „Neu“ stecken, sieht die Formularprüfung nicht: E-Mail ohne passende Tastatur.
  for (const z of ziele.filter((x) => x.oeffner)) for (const f of z.b.felder) if (f.mail && f.type === "text" && f.modus !== "email") aus.proben.push(erg("feld-typ", "befund", { text: f.label || "E-Mail", selektor: f.sel }));
  const proben = [["leer-absenden", probeLeer], ["enter", probeEnter], ["ungueltige-mail", probeMail], ["ungueltige-telefon", probeTelefon], ["vergangenes-datum", probeDatum], ["ungueltige-menge", probeMenge], ["erfolg-ungesehen", probeErfolg], ["nur-farbe", probeFarbe], ["doppelklick", probeDoppel]];
  // Doppeltipp zuletzt: er braucht bis zu zwei Sitzungen.
  // Keine Sitzung für eine Probe, deren Feld das Formular gar nicht hat.
  const braucht = { "enter": (f) => f.haupt && f.tag === "input", "ungueltige-mail": (f) => f.mail, "ungueltige-telefon": (f) => f.type === "tel", "vergangenes-datum": (f) => f.type === "date" && !f.geburt && !f.min, "ungueltige-menge": (f) => f.menge, "nur-farbe": (f) => f.haupt && !f.leer };
  // Reihenfolge nach Nutzen: erst das erste Formular, dann Suche und Filter, danach weitere Formulare.
  const formular = async (ziel) => { for (const [name, f] of proben) if (!braucht[name] || ziel.b.felder.some(braucht[name])) await lauf(name, async (o) => { const r = await mitBereich(o, zaehler, ziel, f); return ziel.oeffner && r ? [].concat(r).map((x) => ({ ...x, box: null })) : r; }, name === "doppelklick" ? 2 * probeMs : probeMs); };
  if (ziele[0]) await formular(ziele[0]);
  await lauf("suche-leer", (o) => probeSuche(o, zaehler));
  await lauf("filter-leer", (o, teil) => probeFilter(o, zaehler, teil));
  await lauf("eingabe-verloren", (o) => probeReiter(o, zaehler));
  for (const ziel of ziele.slice(1)) await formular(ziel);
  await lauf("reiter-lesen", async (o) => { const d = await probeDahinter(o, zaehler); return d ? { dahinter: d } : null; });
  await lauf("schublade", async (o) => {
    const d = await probeSchublade(o, zaehler);
    return [d?.abgeschnitten.length ? { dahinter: { abgeschnitten: d.abgeschnitten } } : null, d?.leererWarenkorb ? erg("liste-leer", "befund", d.knopf, { beleg: { warenkorb: true } }) : null];
  });
  aus.proben = aus.proben.flat().filter((p) => p && p.status);
  aus.blockiert = zaehler.blockiert;
  aus.texte = [...zaehler.texte].slice(0, 200);
  return aus;
}
