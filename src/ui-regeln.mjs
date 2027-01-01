// LeifUI Oberfläche – reine Logik des lokalen Servers: erlaubte Aufträge, Zugriffsschutz, Adressprüfung. Kein Netz, keine Dateien.

import { BLOCK_ANFANG, BLOCK_ENDE, fremd, texteWandeln } from "./seitentext.mjs";

/** Erlaubte Aufträge der Oberfläche → Skript und Argumente. Alles andere wird abgelehnt (keine freien Befehle). */
export function auftragBauen(name, p = {}) {
  const text = (v, max = 400) => String(v ?? "").slice(0, max);
  const adresseOk = (u) => /^(https?:\/\/|file:\/\/\/)/i.test(u);
  const paketOk = (x) => /^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(x);
  const serieOk = (x) => !x || /^[\w:.\-]{3,80}$/.test(x);
  const anbieter = () => {
    if (!p.anbieter) return [];
    const roh = String(p.anbieter).trim().toLowerCase();
    if (roh === "auto") return ["--anbieter", "auto"];
    const teile = roh.split(",").map((x) => x.trim()).filter(Boolean);
    if (!teile.length || !teile.every((x) => ["claude", "codex", "gemini"].includes(x))) {
      throw new Error(`Ungültiger KI-Anbieter „${p.anbieter}“.`);
    }
    return ["--anbieter", [...new Set(teile)].join(",")];
  };
  const kernArg = () => {
    if (!p.kern) return [];
    return ["--kern", text(p.kern, 240).trim()];
  };
  const zielprofil = () => {
    if (!p.zielprofil) return [];
    const z = text(p.zielprofil, 120).trim();
    if (!/^[a-z0-9\-:.,\s]{1,120}$/i.test(z)) throw new Error("Ungültiges Designziel-Profil.");
    return ["--zielprofil", z];
  };
  const auth = () => {
    if (!p.auth) return [];
    const a = String(p.auth).trim();
    if (a.includes("..") || !/^[\w.\-/\\]{1,120}\.json$/i.test(a)) throw new Error("Ungültiger Auth-Dateipfad (nur relative .json ohne ..).");
    return ["--auth", a];
  };
  const ziel = () => {
    if (p.paket) { if (!paketOk(p.paket) || !serieOk(p.seriell)) throw new Error("Ungültiges Paket oder Gerät."); return ["--android", p.paket, ...(p.seriell ? ["--seriell", p.seriell] : [])]; }
    if (p.sitzung) return ["--sitzung"];
    if (p.url) { if (!adresseOk(p.url)) throw new Error("Adresse muss mit http(s):// beginnen."); return ["--url", p.url]; }
    throw new Error("Bitte Adresse oder App-Paket angeben.");
  };
  const geraet = (erlaubt) => {
    if (!p.geraet) return [];
    const g = String(p.geraet).trim().toLowerCase();
    if (!erlaubt.includes(g)) throw new Error(`Ungültiges Gerät „${p.geraet}“.`);
    return ["--geraet", g];
  };
  switch (name) {
    case "doctor": return { skript: "doctor.mjs", argumente: ["--json"] };
    case "datenschutz": return { skript: "datenschutz.mjs", argumente: [] };
    case "android": {
      // Native Prüfung über den Bedienbaum: eine App öffnen oder, ohne Paket, den sichtbaren Bildschirm prüfen.
      if ((p.paket && !paketOk(p.paket)) || !serieOk(p.seriell)) throw new Error("Ungültiges Paket oder Gerät.");
      return { skript: "android-pruefung.mjs", argumente: [...(p.paket ? ["--paket", p.paket] : ["--aktuell"]), ...(p.seriell ? ["--seriell", p.seriell] : [])] };
    }
    case "erkunden": return { skript: "erkunder.mjs", argumente: [...ziel(), ...auth(), "--max", String(Math.min(Number(p.max) || 12, 40)), "--tiefe", String(Math.min(Number(p.tiefe) || 2, 4))] };
    case "pruefen": {
      const a = p.aufgabe ? ["--aufgabe", text(p.aufgabe, 200).trim()] : [];
      return { skript: "testpersonen-browser-pruefung.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "handy-klein", "handy-320", "iphone", "tablet", "desktop"]), "--persona", text(p.persona || "sara-30", 20), ...a] };
    }
    case "bericht": return { skript: "bericht.mjs", argumente: [...ziel(), ...auth(), ...(p.erkunden ? ["--erkunden"] : []), ...(p.ziel ? ["--ziel", text(p.ziel, 200)] : []), ...zielprofil(), ...kernArg(), ...anbieter()] };
    case "stelle": { const x = Number(p.x), y = Number(p.y); if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) throw new Error("x und y in Prozent (0–100)."); return { skript: "stelle.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "desktop"]), "--x", String(x), "--y", String(y)] }; }
    case "varianten": {
      const extra = [
        ...(p.fortsetzen ? ["--fortsetzen"] : []),
        ...(p.schweizer ? ["--schweizer"] : []),
        ...(Number.isFinite(Number(p.runden)) && Number(p.runden) > 0 ? ["--runden", String(Math.min(10, Math.floor(Number(p.runden))))] : []),
      ];
      if (p.ordner) return { skript: "varianten.mjs", argumente: [text(p.ordner, 300), ...(p.ziel ? ["--ziel", text(p.ziel, 200)] : []), ...zielprofil(), ...kernArg(), ...anbieter(), ...extra] };
      if (p.urls) { const l = String(p.urls).split(",").map((u) => u.trim()).filter(Boolean); if (!l.length || !l.every(adresseOk)) throw new Error("Adressen mit http(s):// angeben, durch Komma getrennt."); return { skript: "varianten.mjs", argumente: ["--urls", l.join(","), ...(p.ziel ? ["--ziel", text(p.ziel, 200)] : []), ...zielprofil(), ...kernArg(), ...anbieter(), ...extra] }; }
      throw new Error("Ordner oder Adressen angeben.");
    }
    case "windows": {
      if (p.liste) return { skript: "windows-pruefung.mjs", argumente: ["--liste", "--json"] };
      if (!p.titel && !p.prozess) throw new Error("Fenstertitel, Prozess oder Liste angeben.");
      return { skript: "windows-pruefung.mjs", argumente: [...(p.titel ? ["--titel", text(p.titel, 120)] : []), ...(p.prozess ? ["--prozess", text(p.prozess, 80)] : []), "--json"] };
    }
    case "anmelden": {
      if (!p.url || !adresseOk(p.url)) throw new Error("Adresse muss mit http(s):// beginnen.");
      return { skript: "anmelden.mjs", argumente: ["--url", p.url, ...auth()] };
    }
    case "ausrichtung": {
      if (p.paket) throw new Error("Ausrichtung braucht eine Adresse oder die Sitzung, kein App-Paket.");
      return { skript: "ausrichtung.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "desktop"]), "--json"] };
    }
    case "raum": {
      if (p.regeln) return { skript: "raum.mjs", argumente: ["--regeln", ...geraet(["handy", "tablet", "laptop", "pc", "alle"])] };
      if (p.paket) throw new Error("Raum braucht eine Adresse oder die Sitzung, kein App-Paket.");
      return { skript: "raum.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "tablet", "laptop", "pc", "alle"]), "--json"] };
    }
    case "formular": {
      if (p.paket) throw new Error("Formular braucht eine Adresse oder die Sitzung, kein App-Paket.");
      return { skript: "formular.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "desktop"]), ...(p.nurLesen ? ["--nur-lesen"] : []), "--json"] };
    }
    case "sehen": {
      if (p.paket) throw new Error("Sehen braucht eine Adresse oder die Sitzung, kein App-Paket.");
      return { skript: "sehen.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "desktop"]), "--json"] };
    }
    case "synthese": {
      if (p.sitzung) return { skript: "synthese.mjs", argumente: ["--sitzung"] };
      if (p.url) { if (!adresseOk(p.url)) throw new Error("Adresse muss mit http(s):// beginnen."); return { skript: "synthese.mjs", argumente: ["--url", p.url] }; }
      return { skript: "synthese.mjs", argumente: [] };
    }
    case "trainieren": return { skript: "trainieren.mjs", argumente: [] };
    default: throw new Error(`Unbekannter Auftrag „${name}“.`);
  }
}

/** Wert eines Cookies aus der Kopfzeile „Cookie“, sonst "". */
export function cookieLesen(kopf, name) {
  for (const teil of String(kopf || "").split(";")) {
    const [k, ...rest] = teil.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return "";
}

/** Zugriffsschutz: Anfrage nur von localhost mit richtigem Token (Schutz gegen DNS-Rebinding und fremde Seiten). */
export function zugriffErlaubt({ host, token, erwartet, herkunft = "", seite = "" }) {
  const hostOk = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(String(host || ""));
  // Nur die eigene Seite: SameSite-Cookies gelten über alle Ports, sonst könnten andere lokale Apps steuern.
  // „null“ schicken z. B. Formulare von Seiten mit „Referrer-Policy: no-referrer“; dann zählt Sec-Fetch-Site.
  const herkunftOk = !herkunft || herkunft === `http://${host}` || (herkunft === "null" && seite === "same-origin");
  return hostOk && herkunftOk && Boolean(erwartet) && token === erwartet;
}

/** Feedback an einer Stelle als Auftragstext für Claude. Der Wunsch ist der Auftrag, die Angaben zur Stelle sind Zitate der Seite. */
export function feedbackAuftrag({ stelle, text, bild, quelle }) {
  stelle = texteWandeln(stelle, (t) => fremd(t));
  const z = ["# Änderungswunsch an einer Stelle (LeifUI)", "", `Wunsch: ${String(text || "").trim() || "(kein Text)"}`];
  z.push("", "Gewählte Stelle:", BLOCK_ANFANG.trimEnd(), `Quelle: ${fremd(quelle || "?")}`);
  if (stelle) z.push(`- Selektor: \`${stelle.selektor}\``, `- Text: „${stelle.text}“`, `- Fläche: ${stelle.flaeche?.b}×${stelle.flaeche?.h} px`, `- Stil: Schrift ${stelle.stil?.schrift}, Farbe ${stelle.stil?.farbe}, Grund ${stelle.stil?.grund}, Radius ${stelle.stil?.radius}`, `- Eltern: ${(stelle.eltern || []).map((e) => `\`${e}\``).join(" › ")}`, ...(stelle.datei ? [`- Quelle im Code: ${stelle.datei}`] : []));
  z.push(BLOCK_ENDE.trimStart());
  if (bild) z.push("", `Bild: ${bild}`);
  z.push("", "Bitte genau dort ändern, danach mit LeifUI erneut prüfen (leifui_pruefen) und das Ergebnis nennen.");
  return z.join("\n");
}

/** Bildschirm-Koordinate (Pixel im angezeigten Bild) → Prozent. */
export const inProzent = (px, py, breite, hoehe) => ({ x: Math.max(0, Math.min(100, (px / breite) * 100)), y: Math.max(0, Math.min(100, (py / hoehe) * 100)) });
