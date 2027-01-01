# LeifUI — measure how usable your app is

**LeifUI measures how easy an app is to use, one task at a time: taps, thumb travel in real millimetres,
reach zones for one-handed use, detours, tiny targets, dead taps and estimated task time (KLM).**
It drives a real browser with Playwright, taps by coordinates like a thumb, and compares every path
with the shortest known path for the same task. A ratchet keeps paths from getting worse.

Around that core it keeps a deterministic rule layer (WCAG 2.2 via axe-core, APCA contrast, target size,
design-token fidelity), simulated personas (12–90 years) and an MCP server for Claude Code, Codex and Gemini CLI.

*(Deutsch: [LIESMICH.md](LIESMICH.md) · Concept: [BEDIENBARKEIT-KONZEPT.md](BEDIENBARKEIT-KONZEPT.md) · Evidence: [EVIDENZ.md](EVIDENZ.md) · Rules & personas: [KONZEPT.md](KONZEPT.md) · Sources: [QUELLEN.md](QUELLEN.md))*

**Status:** v3.11 combines the deterministic **usability measurement core** (`bedienung`, `vergleich`, `entdecken`, `schwarm`, `verbesserung`, `abgleich`), **checks for alignment, forms and vision** (`ausrichtung`, `formular`, `sehen`), the **Atelier** for generating and comparing designs (`leifui atelier`), a **fixed design procedure** with blind choice (`leifui verfahren`, also as standalone window `leifui app` and as Claude mod), **Studio v2 Dual-Emulator** (`leifui ui` with built-in demo app & 390/1280 live view), **3-Axis Variants & Goal Profiles** (`leifui varianten`, `leifui ziele`), and **multi-provider freedom** (Claude Code, Codex CLI, Gemini CLI, or 100 % offline rules). The earlier ML/GPU training scripts (goldset, Bradley-Terry weight training, UIClip/Colab GPU) remain frozen in git history up to `d116b9e`.

## Evidence layers

| Layer | Examples | Status |
|---|---|---|
| `●` measured | taps, thumb travel, characters typed, scroll distance, dead taps, target size, WCAG findings | deterministic |
| `◐` model | reach zones (Le 2018, Bergstrom-Lehtovirta 2014), expected miss rate (Parhi 2006), KLM time (Bi 2013, Palin 2019), persona heuristics | values from peer-reviewed studies, remaining assumptions marked; see EVIDENZ.md |
| `○` hint | AI persona comments | opinion, never a score |

There is no overall grade.

## Measure a task (Playwright)

```js
import { test, expect } from "@playwright/test";
import { bedienRekorder, kontextFuer } from "leifui-tools/bedienung-browser";
import { berichtMd, daumenkarteSvg } from "leifui-tools/bedienung";

test("add a task", async ({ browser }) => {
  const page = await (await browser.newContext(kontextFuer("handy"))).newPage();
  await page.goto("http://localhost:5173");
  const r = await bedienRekorder(page, { geraet: "handy" });   // 390 × 844 px = 64.6 × 139.8 mm
  await r.tippe(page.getByRole("button", { name: "New task" }));
  await r.eingeben(page.getByLabel("Title"), "Buy milk");
  await r.taste("Enter");
  const k = r.kennzahlen();
  // { taps, daumenwegMm, umgreifen, fehltaps, scrollBildschirme, eingabeZeichen, klmSekunden, tapListe, … }
  expect(k.umgreifen).toBe(0);
});
```

- The recorder never scrolls silently: if a target is off screen it swipes visibly and counts the distance.
- A tap with no visible effect is a dead tap; a sheet, step or page change counts as a new view (adds a KLM think step).
- `sperrePruefen(baseline, current)` reports every metric that got worse; `baselineAus(results)` writes a compact baseline.
- `berichtMd(results)` and `daumenkarteSvg(metrics)` render a report and a thumb map (zones, numbered taps, path).
- Devices with physical size: `handy`, `handy-klein`, `handy-gross`, `pixel-8` (`GERAETE_MM`).

## Built on Impeccable

`leifui basis` uses [Impeccable](https://impeccable.style) by Paul Bakaus as the design foundation and puts LeifUI's usability measurements on top.
LeifUI ships no Impeccable code: the command starts the original, unmodified npm package (`npx impeccable@4 detect`), so installs go to the original project.
Every report names the author, license and source. To get the full design skill for your coding agent, install it directly:

```bash
npx impeccable install
```

If you find it useful, star [pbakaus/impeccable](https://github.com/pbakaus/impeccable). Impeccable is licensed under Apache-2.0. LeifUI is an independent project, not affiliated with or endorsed by Impeccable.

## Design by procedure: standalone app and Claude mod

`leifui verfahren "Watering plan for house plants"` runs one fixed procedure instead of a single prompt:

1. **Plan:** goal, criteria, seed and decision rules are fixed and hashed before the first draft exists.
2. **Draft:** Claude, GPT and Gemini (whichever you are signed in to) design independently. Code deals different layouts, type and colour strategies. One deliberately ordinary draft serves as the reference.
3. **Measure:** a real browser and [Impeccable](#built-on-impeccable) check every draft.
4. **Repair:** measured errors are fixed. A new version stays only if it has measurably fewer errors.
5. **Jury:** the AIs compare two drafts at a time, twice with swapped order. No AI judges its own work while another one is available.
6. **You decide** before you see who made what and what the jury said.

The protocol keeps measurements (●), AI opinions (○) and your decision (◆) apart and says so when there is no clear winner. What is backed by studies and what is an assumption: [EVIDENZ.md](EVIDENZ.md).

- **Standalone app:** `leifui app` opens its own window. `leifui app --installieren` adds Start menu and desktop shortcuts on Windows.
- **Claude mod:** `/leifui <what to design>` shows plan, progress, blind choice and result in a pane next to the chat. From a clone: `claude plugin marketplace add .`, then `claude plugin install leifui@leifui`.
- **Cost:** the AIs run through your own sign-ins and use their quota. The plan shows the number of requests before anything starts. Gemini only runs with free access or Google sign-in, never through a paid key.

## Compare with other apps

`leifui vergleich --app my-app.mjs` measures the same core tasks (add a task, tick it off) in freely usable web apps that need no account (Super Productivity, TodoMVC) and in your own app, under identical conditions: same browser, devices, hands and network rule, 5 repetitions in fresh contexts by default, app order rotated per repetition. The report shows median and range per cell and lists where your app trails the best one only when the gap exceeds a tolerance and holds up (exact Mann-Whitney U, p < 0.05, with Cliff's delta). No overall grade.

## Autonomous test personas

`leifui entdecken --app my-app.mjs --personen jonas-18,sara-30` lets an AI persona (Claude Code, no tools) reach a goal without knowing the path: it sees a screenshot with numbered controls and their list and chooses one action per step. Each action runs through the recorder with thumb-like scatter, so real miss taps happen; success comes from the app state. The report shows success rate, steps, miss taps, efficiency against the ideal path and the persona's think-aloud for every detour.

## Calibrate once, then gate changes

- `leifui abgleich` compares one-time observations of real people (template `daten/beobachtung-vorlage.json`, protocol in `TESTPROTOKOLL.md`) with the model and the AI personas: time factor real ÷ KLM with a bootstrap 95 % interval, Spearman rank agreement across tasks, success real vs AI.
- `leifui verbesserung --app my-app.mjs --vorher-messen`, change the UI, then `leifui verbesserung --app my-app.mjs`: every metric is rated better, same, worse or unclear with the same statistics; a reliable regression exits with code 1.

## Core commands

| Command | Purpose |
|---|---|
| `leifui init --mcp` | Auto-detect tokens & dev URL, create `leifui.json` and `.mcp.json` (`--gitignore`, `--zielprofil`) |
| `leifui projekt [dir] [--pruefen]` | Detect the languages and parts of a project, start them and test every UI, mixed stacks included: Kotlin, Java, Dart, JavaScript, TypeScript, C#, C++, Python, R, Julia, Mojo, PHP, Ruby, Go, Rust (SQL through the app that shows the data), and static pages (`index.html` or `lokal` in `leifui.json`), which LeifUI serves itself. Starts nothing without `--pruefen`, never installs anything |
| `leifui atelier` | **Atelier**: generate several app designs, click through them, vary, comment and refine them with self-critique; "picture first" turns an image you had painted in any image tool into a clickable design (also as MCP tool `leifui_atelier`) |
| `leifui verfahren "<task>"` | **Design procedure**: independent drafts by several AIs, measured in the browser and by Impeccable, repaired, compared blind, chosen by you (see [above](#design-by-procedure-standalone-app-and-claude-mod)) |
| `leifui app` | The same as a standalone window with its own projects folder |
| `leifui ui --offen` | Start **Studio v2** (`390 Touch + 1280 Desktop` Dual-Emulator, built-in demo app, live check, multi-provider AI) |
| `leifui basis [files] --url <url>` | Runs [Impeccable](https://impeccable.style) first, then LeifUI on top, one combined report (see [Built on Impeccable](#built-on-impeccable)) |
| `leifui pruefen --url <url>` | Rule layer and personas (perception, comprehension, motor/thumb, findability, conventions, moments, WCAG 2.2) |
| `leifui erkunden --url <url>` | Crawl screens safely, navigation graph, ARIA snapshots, empty/error states, `replay.html` |
| `leifui varianten <dir>` | 3-axis variant comparison (**Ruhe / Hierarchie / Charakter**), Swiss tournament, `--anbieter auto` |
| `leifui ausrichtung --url <url>` | Optical centering, shared edges, spacing and grid: draws guide lines, tries each fix in the browser, learns per project |
| `leifui raum --url <url>` | Empty space, proximity and button sizes on phone, tablet, laptop and PC: margins, holes, grouping, label placement, delete buttons, tap-miss odds, each with an evidence mark; `--regeln` prints the target values |
| `leifui ziele` | List or blend goal profiles (`ultra-minimal`, `adhs-fokus`, `fokus-verspielt`, `neobrutalismus`, …) |
| `leifui konzept <file>` / `leifui soll <file>` | Iterative spec audit and live measurement against numeric targets |
| `leifui aehnlichkeit --ansichten <json>` | Page similarity: tracks every element across all pages, overlays and plays them back, reports jumps in px, foreign components and a fitting transition per page change |
| `leifui formular --url <url>` | Form fields: mobile keyboard, autofill, labels; on local pages also error timing, hidden errors and lost input |
| `leifui kontrast --url <url>` | What draws the eye and through which contrast (lightness, colour, size, type, space, rotation, detail, motion); advises to highlight the main action or flatten its rivals, flags noise and near-misses that look like mistakes |
| `leifui sehen --url <url>` | One sheet with colour blindness, cataract, glaucoma, sunlight, dark mode and thumb zones; exact replacement colours and overflow fixes |
| `leifui pruefen --alle-seiten` | Walks your own site (links and sitemap), one page per template; limits in `leifui.json` fail the run |
| `leifui entdecken … --wiederholen` | Replays paths the AI found, without AI; exit 1 when one breaks |
| `leifui synthese` | Sensitivity gate: 17 injected UI, form and vision defects must be found |
| `leifui kalibrieren` | Compare simulation with observations of real people (`TESTPROTOKOLL.md`) |
| `leifui android --paket <id>` (or `--aktuell`) / `leifui windows --titel "<name>"` | Native Android (adb) and Windows (UI Automation) audits |
| `leifui stelle`, `leifui diff`, `leifui vorbilder`, `leifui ki` | Point → element, layout diff, reference apps, AI persona comments |
| `leifui anmelden`, `leifui datenschutz`, `leifui doctor`, `leifui update` | Login state, privacy scan, self-check, update check |

## Quick start

Requires **Node.js ≥ 22**. Works locally with zero lock-in (Claude Code, Codex CLI, Gemini CLI, or pure offline rules).

```bash
git clone https://github.com/leifsterman/leifui_better_UI.git
cd leifui_better_UI && npm install && npx playwright install chromium && npm link
```

Or install directly from GitHub:

```bash
npm install -g github:leifsterman/leifui_better_UI
```

The Playwright download is optional if Chrome or Edge is installed; LeifUI then uses that browser. `leifui doctor` shows which one starts.

In your app folder:

```bash
leifui init --mcp --gitignore
leifui doctor
leifui ui --offen
```

## MCP for AI coding agents

`src/leifui-mcp.mjs` is a dependency-free stdio MCP server: `leifui_profil`, `leifui_profil_setzen`, `leifui_pruefen`, `leifui_befund`, `leifui_empfehlung`, `leifui_erkunden`, `leifui_aehnlichkeit`, `leifui_schwarm`, `leifui_projekt`, `leifui_konzept`, `leifui_soll`, `leifui_ziele`, `leifui_varianten`, `leifui_varianten_vorschlagen`, `leifui_auswahl`, `leifui_mission`, `leifui_bericht`, `leifui_vertiefen`, `leifui_urteil`, `leifui_auftraege`, `leifui_stelle`, `leifui_aria`, `leifui_diff`, `leifui_synthese`, `leifui_windows`, `leifui_doctor`, `leifui_ausrichtung`, `leifui_formular`, `leifui_sehen`, `leifui_raum`.

```bash
claude mcp add leifui -- node /path/to/leifui/src/leifui-mcp.mjs
codex mcp add leifui -- node /path/to/leifui/src/leifui-mcp.mjs
gemini extensions link /path/to/leifui
```

## Roadmap

See [BEDIENBARKEIT-KONZEPT.md](BEDIENBARKEIT-KONZEPT.md): task catalogue with ideal paths (done for the first app),
a session service and a swarm of AI testers that only see the screen and tap by coordinates, then calibration with real people.

## Persona check in Playwright

`leifui-tools` is not on the npm registry. Use the source checkout (`npm link`, then `npm link leifui-tools` in your project).

```js
import { test } from "@playwright/test";
import { pruefeSeite, erwarteTestperson, geraetProfil } from "leifui-tools";
import { apcaPruefen } from "leifui-tools/apca";

test.use(geraetProfil("handy").kontext);

test("Persona finds search and meets contrast", async ({ page }) => {
  await page.goto("/");
  const bericht = await pruefeSeite(page, { persona: "jonas-18", aufgaben: ["suche"] });
  erwarteTestperson(bericht, {
    aufgabenGeloest: true,
    nichtRot: ["bedienen", "finden"],
    keine: ["ohne-namen", "kontrast"],
  });
});
```

---

## Alignment, centering and grid

`leifui ausrichtung` measures the visible shape (arrow, ×, label glyphs) instead of its box, decides per area
which guide makes sense (centre axis for forms, left edge for long text, lists and tables) and keeps only fixes
that verifiably work without shifting anything else. When a side bar or side panel occupies an edge, cards and
forms are centred against the remaining space, and the image shows which middle applies and why. In Studio: button "Hilfslinien" or key `L`, then
"Ausrichten" or "Passt so" (intended). It learns from fixed, ignored and confirmed spots on your own pages;
ids and numbers stay in `.leifui/lernen/ausrichtung.json`. Opt out with `--ohne-lernen` or
`"schalter": { "lernen": false }`. Thresholds are LeifUI heuristics, not a standard.

## Operating the app

On local pages `leifui pruefen` does not only look, it tries the app, each probe in a fresh throwaway browser
context: "delete all" or deleting one entry without confirmation or undo, empty input, missing fields reported only by a
browser dialog, Enter, invalid e-mail, a phone number answered with a technical code, past booking date, negative
quantity, double tap (also when only a booking number counts up), saving without visible or announced feedback, errors
shown only by color, empty search, filter or list without a hint (also after ticking off the last item), and input lost
on tab switches. Forms that only open behind "+" or
"New" are opened first, the panels behind tabs are read too, and side panels are opened (cut-off close button, empty
cart without a hint). It also reports clickable things a keyboard cannot
reach, switches hidden with `display:none`, unnamed symbol buttons and radio groups, buttons hidden under fixed
bars or cut off at an edge, mixed German "du" and "Sie", and error codes, `NaN` or `undefined` shown to the user.

The page loads as usual (each probe loads it again, so whatever it sends to its own server while loading is sent each
time), except that writes and WebSocket connections to other hosts, including `.local` devices on your network, are
already held back while it loads. While a probe runs, only what the page had loaded and its own program
files go through (real files, no `/api/` paths, at most a version stamp in the address); everything else, `GET` calls
included, is held back like a slow server and never reaches it. Full page loads are answered with "no content",
redirects to other hosts are not followed, new WebSocket connections are only simulated, pages that run web workers are not operated, and scripts are switched off
before a probe's browser context closes.

Payment, order, sign-out, subscription, cancellation, money transfer and publish buttons and anything with a price are
left alone, and payment methods, payment or subscription options are not selected (consent boxes are). Save and send
buttons are tapped, and so are delete buttons, including "delete all" and "delete account" (not "delete all" for money,
orders or subscriptions), because checking for a confirmation is the point; nothing they trigger reaches the server. A
button is only tapped while it is still the one that was checked, and pages that redirect to a foreign host are not
operated. What could not be judged is listed as "not checked", never as fine. `befunde.json` next to the report lists
every finding once, with selectors and concrete values, for coding agents. Skip the probes with `--ohne-bedienen`.

## Forms

`leifui formular` checks mobile keyboard, autofill, placeholder-only labels and checkbox labels, each with the exact
attribute to add. On local pages (localhost, 127.0.0.1, file) it also types and submits in a throwaway browser context
to find errors shown too early, errors outside the viewport and lost input. Writing requests and navigations are held
back; forms that delete, buy or sign out are skipped. Use `--nur-lesen` to only read.

## Seeing, limits and AI-free replays

- `leifui sehen` suggests the nearest text colour that reaches the contrast target, preferring your own design tokens, in
  light and dark. It names the elements that make a page too wide and tries the fix in the browser (also at 320 px, WCAG
  1.4.10). In Studio: select "Sicht" or key `S`. Colour blindness uses the published matrices of Machado et al. 2009;
  blur, cataract, glaucoma and sunlight are illustrations, not measurements.
- `leifui pruefen --alle-seiten 12` only walks local pages or hosts listed in `leifui.json`. Limits:
  `"grenzen": { "hoch": 0, "punkte": 70, "ladezeitMs": 3000, "arten": { "kontrast": 0 } }`.
- `leifui entdecken` stores every successful path in `.leifui/wege` (role and name, no XPath). `--wiederholen` replays them
  for free, `--heilen` lets the AI find a new way from the broken step. `--speicher an` reuses answers for an identical
  screenshot and prompt; reused runs are not a new sample, and the report says so.

## Animated mascots and stick figures

`leifui-tools/figur` checks a character drawn in the UI with pure rules, no DOM needed:
face lines at most 60 % of the body stroke and never over 1.8 px, no mirrored (twinned)
rest pose, a line of action instead of a straight vertical, no pose held longer than 2.5 s,
more than the front view, and no turning under reduced motion.

```js
import { figurPruefen } from "leifui-tools/figur";
const { befunde } = figurPruefen({ gesicht: { gesichtPx: 3.1, koerperPx: 2.6 }, winkel: [0, 32, -55] });
```

Sources: [QUELLEN.md](QUELLEN.md) (figures and mascots).

## Testing & CI

```bash
npm test
npm run doctor
```

Every rule module (`src/*-regeln.mjs`) is pure JavaScript with zero network or filesystem dependencies, verified across **Ubuntu, Windows, and macOS** in GitHub Actions.

---

## Community and project policies

- [Contributing guidelines](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Open an issue](https://github.com/leifsterman/leifui_better_UI/issues)
- [View the source and releases](https://github.com/leifsterman/leifui_better_UI)

## License

[MIT](LICENSE)
