import test from "node:test";
import assert from "node:assert/strict";
import {
  kastenAbstaende,
  kastenZentrierungPruefen,
  gleicheAbstaendePruefen,
  zentrierungBewerten,
} from "../src/zentrierung-regeln.mjs";

test("kastenAbstaende misst exakt mittige und verschobene Boxen", () => {
  const mittig = kastenAbstaende(
    { left: 0, top: 0, width: 200, height: 48 },
    { left: 50, top: 12, width: 100, height: 24 },
  );
  assert.equal(mittig.links, 50);
  assert.equal(mittig.rechts, 50);
  assert.equal(mittig.oben, 12);
  assert.equal(mittig.unten, 12);
  assert.equal(mittig.mittigX, true);
  assert.equal(mittig.mittigY, true);

  const schief = kastenAbstaende(
    { left: 0, top: 0, width: 200, height: 48 },
    { left: 60, top: 16, width: 100, height: 24 },
  );
  assert.equal(schief.diffX, 20);
  assert.equal(schief.diffY, 8);
  assert.equal(schief.versatzX, 10);
  assert.equal(schief.mittigX, false);
  assert.equal(schief.mittigY, false);
});

test("kastenZentrierungPruefen erkennt echte VersÃ¤tze und vermeidet Fehlalarme", () => {
  // Sauber mittig innerhalb Rundungstoleranz (2 px)
  assert.equal(
    kastenZentrierungPruefen({
      selektor: "button.pille",
      elternSelektor: ".zeile",
      aussen: { left: 0, top: 0, width: 200, height: 44 },
      innen: { left: 51, top: 11, width: 100, height: 22 },
      absichtX: true,
      absichtY: true,
    }),
    null,
  );

  // Horizontal schief im zentrierten Kasten
  const h = kastenZentrierungPruefen({
    selektor: ".titel",
    elternSelektor: ".karte",
    aussen: { left: 0, top: 0, width: 300, height: 120 },
    innen: { left: 24, top: 40, width: 264, height: 40 },
    absichtX: true,
    absichtY: false,
  });
  assert.equal(h?.art, "zentrierung");
  assert.equal(h?.achse, "x");
  assert.equal(h?.schwere, "mittel");
  assert.equal(h?.diffX, 12);

  // Vertikal schief in Knopf/Pille
  const v = kastenZentrierungPruefen({
    selektor: "button.pille",
    elternSelektor: "button.pille",
    aussen: { left: 0, top: 0, width: 180, height: 44 },
    innen: { left: 40, top: 14, width: 100, height: 24 },
    absichtX: true,
    absichtY: true,
  });
  assert.equal(v?.art, "zentrierung");
  assert.equal(v?.achse, "y");
  assert.equal(v?.diffY, 8);

  // Fehlalarm-Schutz: bewusst linksbÃ¼ndiger FlieÃŸtext
  assert.equal(
    kastenZentrierungPruefen({
      selektor: "p.text",
      elternSelektor: ".karte",
      aussen: { left: 0, top: 0, width: 320, height: 140 },
      innen: { left: 16, top: 20, width: 164, height: 40 },
      absichtX: false,
      absichtY: false,
    }),
    null,
  );

  // Fast-mittig-Heuristik ohne explizites text-align: center
  const fast = kastenZentrierungPruefen({
    selektor: ".box",
    elternSelektor: ".karte",
    aussen: { left: 0, top: 0, width: 300, height: 120 },
    innen: { left: 42, top: 40, width: 228, height: 40 },
    absichtX: false,
    absichtY: false,
  });
  assert.equal(fast?.art, "zentrierung");
  assert.equal(fast?.diffX, 12);

  // Knopf mit seitlichem Zusatz (z. B. Starten + 10 Min) ignoriert X-Abweichung
  assert.equal(
    kastenZentrierungPruefen({
      selektor: "button.jk-start",
      elternSelektor: "button.jk-start",
      aussen: { left: 0, top: 0, width: 240, height: 48 },
      innen: { left: 16, top: 12, width: 100, height: 24 },
      absichtX: true,
      absichtY: true,
      hatRandZusatz: true,
    }),
    null,
  );
});

test("gleicheAbstaendePruefen prÃ¼ft GleichmÃ¤ÃŸigkeit, Spacer-Schutz und Gesamt-Zentrierung", () => {
  // GleichmÃ¤ÃŸige AbstÃ¤nde (10 / 10 / 10) und zentriert
  assert.deepEqual(
    gleicheAbstaendePruefen({
      selektor: ".symbole",
      richtung: "x",
      elternRect: { left: 0, top: 0, width: 262, height: 48 },
      kinder: [
        { selektor: "a", left: 20, top: 0, width: 48, height: 48 },
        { selektor: "b", left: 78, top: 0, width: 48, height: 48 },
        { selektor: "c", left: 136, top: 0, width: 48, height: 48 },
        { selektor: "d", left: 194, top: 0, width: 48, height: 48 },
      ],
      zentriertBeabsichtigt: true,
    }),
    [],
  );

  // Ungleiche AbstÃ¤nde (10 / 18 / 10)
  const ungleich = gleicheAbstaendePruefen({
    selektor: ".symbole",
    richtung: "x",
    elternRect: { left: 0, top: 0, width: 270, height: 48 },
    kinder: [
      { selektor: "a", left: 20, top: 0, width: 48, height: 48 },
      { selektor: "b", left: 78, top: 0, width: 48, height: 48 },
      { selektor: "c", left: 144, top: 0, width: 48, height: 48 },
      { selektor: "d", left: 202, top: 0, width: 48, height: 48 },
    ],
    zentriertBeabsichtigt: true,
  });
  assert.equal(ungleich.length, 1);
  assert.equal(ungleich[0].art, "abstand-ungleich");
  assert.equal(ungleich[0].diff, 8);
  assert.deepEqual(ungleich[0].luecken, [10, 18, 10]);

  // Bewusster Header-Spacer [8, 180, 8] -> kein Fehlalarm
  assert.deepEqual(
    gleicheAbstaendePruefen({
      selektor: "header",
      richtung: "x",
      elternRect: { left: 0, top: 0, width: 390, height: 48 },
      kinder: [
        { selektor: "a", left: 10, top: 0, width: 44, height: 44 },
        { selektor: "b", left: 62, top: 0, width: 44, height: 44 },
        { selektor: "c", left: 286, top: 0, width: 44, height: 44 },
        { selektor: "d", left: 338, top: 0, width: 44, height: 44 },
      ],
    }),
    [],
  );

  // Gesamtgruppe schief in zentriertem Container (links 28, rechts 12)
  const schiefGruppe = gleicheAbstaendePruefen({
    selektor: ".tabs",
    richtung: "x",
    elternRect: { left: 0, top: 0, width: 204, height: 44 },
    kinder: [
      { selektor: "a", left: 28, top: 0, width: 48, height: 44 },
      { selektor: "b", left: 86, top: 0, width: 48, height: 44 },
      { selektor: "c", left: 144, top: 0, width: 48, height: 44 },
    ],
    zentriertBeabsichtigt: true,
  });
  assert.equal(schiefGruppe.length, 1);
  assert.equal(schiefGruppe[0].art, "zentrierung");
  assert.equal(schiefGruppe[0].diffX, 16);
});

test("zentrierungBewerten sortiert und dedupliziert sauber", () => {
  const res = zentrierungBewerten({
    kaesten: [
      { selektor: "a", elternSelektor: "a", aussen: { left: 0, top: 0, width: 200, height: 44 }, innen: { left: 54, top: 10, width: 100, height: 24 }, absichtX: true, absichtY: true },
      { selektor: "a", elternSelektor: "a", aussen: { left: 0, top: 0, width: 200, height: 44 }, innen: { left: 54, top: 10, width: 100, height: 24 }, absichtX: true, absichtY: true },
    ],
    reihen: [],
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].art, "zentrierung");
});
