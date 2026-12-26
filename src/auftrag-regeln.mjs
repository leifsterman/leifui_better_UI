// LeifUI Aufträge – reine Logik: erlaubte Aufträge des MCP-Servers → Skript und geprüfte Argumente. Kein Netz, keine Dateien.

/** Erlaubte Aufträge → Skript und Argumente. Alles andere wird abgelehnt (keine freien Befehle). */
export function auftragBauen(name, p = {}) {
  const text = (v, max = 400) => String(v ?? "").slice(0, max);
  const adresseOk = (u) => /^(https?:\/\/|file:\/\/\/)/i.test(u);
  const paketOk = (x) => /^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(x);
  const serieOk = (x) => !x || /^[\w:.\-]{3,80}$/.test(x);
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
    case "erkunden": return { skript: "erkunder.mjs", argumente: [...ziel(), ...auth(), "--max", String(Math.min(Number(p.max) || 12, 40)), "--tiefe", String(Math.min(Number(p.tiefe) || 2, 4))] };
    case "pruefen": {
      const a = p.aufgabe ? ["--aufgabe", text(p.aufgabe, 200).trim()] : [];
      return { skript: "testpersonen-browser-pruefung.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "handy-klein", "handy-320", "iphone", "tablet", "desktop"]), "--persona", text(p.persona || "sara-30", 20), ...a] };
    }
    case "aehnlichkeit": {
      const mehr = [...geraet(["handy", "desktop"]), "--max", String(Math.max(2, Math.min(Number(p.max) || 8, 20))), "--json"];
      if (p.ansichten) { const d = String(p.ansichten).trim(); if (d.includes("..") || !/^[\w.\-/\\]{1,120}\.json$/i.test(d) || /^[/\\]/.test(d)) throw new Error("Ungültige Ansichten-Datei (nur relative .json ohne ..)."); return { skript: "aehnlichkeit.mjs", argumente: ["--ansichten", d, ...mehr] }; }
      if (p.urls) { const u = String(p.urls).split(",").map((x) => x.trim()).filter(Boolean); if (u.length < 2 || u.length > 20 || !u.every(adresseOk)) throw new Error("urls: 2 bis 20 Adressen mit http(s)://, durch Komma getrennt."); return { skript: "aehnlichkeit.mjs", argumente: ["--urls", u.join(","), ...mehr] }; }
      if (p.paket) throw new Error("Ähnlichkeit misst nur Webseiten.");
      return { skript: "aehnlichkeit.mjs", argumente: [...ziel(), ...mehr] };
    }
    case "stelle": { const x = Number(p.x), y = Number(p.y); if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) throw new Error("x und y in Prozent (0–100)."); return { skript: "stelle.mjs", argumente: [...ziel(), ...auth(), ...geraet(["handy", "desktop"]), "--x", String(x), "--y", String(y)] }; }
    case "windows": {
      if (p.liste) return { skript: "windows-pruefung.mjs", argumente: ["--liste", "--json"] };
      if (!p.titel && !p.prozess) throw new Error("Fenstertitel, Prozess oder Liste angeben.");
      return { skript: "windows-pruefung.mjs", argumente: [...(p.titel ? ["--titel", text(p.titel, 120)] : []), ...(p.prozess ? ["--prozess", text(p.prozess, 80)] : []), "--json"] };
    }
    case "anmelden": {
      if (!p.url || !adresseOk(p.url)) throw new Error("Adresse muss mit http(s):// beginnen.");
      return { skript: "anmelden.mjs", argumente: ["--url", p.url, ...auth()] };
    }
    case "synthese": {
      if (p.sitzung) return { skript: "synthese.mjs", argumente: ["--sitzung"] };
      if (p.url) { if (!adresseOk(p.url)) throw new Error("Adresse muss mit http(s):// beginnen."); return { skript: "synthese.mjs", argumente: ["--url", p.url] }; }
      return { skript: "synthese.mjs", argumente: [] };
    }
    default: throw new Error(`Unbekannter Auftrag „${name}“.`);
  }
}
