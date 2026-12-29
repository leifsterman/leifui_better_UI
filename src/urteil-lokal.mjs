// LeifUI – zweite Meinung zu neuen Beschriftungen von einem Modell auf dem eigenen Rechner (Ollama). Kostet nichts,
// nichts verlässt den Rechner. Das Urteil kann eine Änderung nur ablehnen, nie allein durchsetzen.
export const STANDARD_MODELL = "qwen3-vl:4b-instruct";
const ADRESSE = "http://127.0.0.1:11434/api/chat";

async function fragen(text, { modell, holen }) {
  const antwort = await holen(ADRESSE, { method: "POST", signal: AbortSignal.timeout(180000), headers: { "content-type": "application/json" }, body: JSON.stringify({ model: modell, stream: false, think: false, messages: [{ role: "user", content: text }], options: { temperature: 0.3, num_predict: 16 } }) });
  if (!antwort.ok) throw new Error(`Ollama antwortet mit ${antwort.status}`);
  return String((await antwort.json()).message?.content || "").trim().toUpperCase().match(/\b(A|B|GLEICH)\b/)?.[1] || "GLEICH";
}

/** Dreimal fragen, die Reihenfolge wechselt (kleine Modelle bevorzugen gern eine Stelle). 2 von 3 für das Neue. */
export async function beschriftungBesser({ funktion, alt, neu }, { modell = STANDARD_MODELL, holen = fetch } = {}) {
  let dafuer = 0;
  for (const neuIstA of [false, true, false]) {
    const [a, b] = neuIstA ? [neu, alt] : [alt, neu];
    const wahl = await fragen(`Ein Knopf in einer deutschen Planer-App. Was er tut: „${funktion}“.\nWelche sichtbare Beschriftung versteht jemand, der die App zum ersten Mal sieht, leichter und richtiger?\nA: ${a ? `„${a}“` : "nur ein Symbol ohne Wort"}\nB: ${b ? `„${b}“` : "nur ein Symbol ohne Wort"}\nAntworte nur mit A, B oder GLEICH.`, { modell, holen });
    if (wahl === (neuIstA ? "A" : "B")) dafuer++;
  }
  return dafuer >= 2;
}

/** Gründe zur Ablehnung; leer heißt: alle neuen Beschriftungen sind nach Meinung des Modells besser. */
export async function beschriftungenUrteilen(paare, optionen) {
  const gruende = [];
  try {
    for (const p of paare.slice(0, 8)) if (!(await beschriftungBesser(p, optionen))) gruende.push(`Lokales Modell: „${p.neu}“ ist nicht verständlicher als „${p.alt || "das Symbol"}“ (${p.funktion})`);
  } catch (e) { gruende.push(`Lokales Urteil nicht möglich (läuft Ollama?): ${e.message}`); }
  return gruende;
}
