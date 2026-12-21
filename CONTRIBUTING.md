# Contributing to LeifUI

Thank you for considering a contribution. LeifUI is actively developed and some evaluation features are experimental. Contributions should preserve that distinction.

## Before opening an issue

- Search existing issues to avoid duplicates.
- Include the LeifUI version, Node.js version, operating system, and the exact command used.
- For bugs, provide a minimal reproducible example and expected versus actual behavior.
- Remove credentials, cookies, personal data, private URLs, and unredacted screenshots.

## Development setup

LeifUI requires Node.js 22 or newer.

```bash
git clone https://github.com/leifsterman/leifui.git
cd leifui
npm install
npm test
```

For browser-based checks, install the required Playwright browser:

```bash
npx playwright install chromium
```

LeifUI falls back to an installed Chrome or Edge. Without any browser, browser tests are skipped; set `LEIFUI_BROWSERTESTS=pflicht` (as CI does) to make that a failure.

Run the repository checks before submitting:

```bash
npm test
npm run synthese
npm run doctor
```

Some optional checks require local tools or devices. Explain any skipped check in your pull request rather than presenting it as passed.

## Contribution principles

1. **Keep evidence types separate.** Deterministic rule results, simulated-persona outputs, and AI judgments must not be presented as interchangeable evidence.
2. **Do not overstate validation.** Small or creator-labeled datasets are exploratory. Describe dataset size, evaluator count, split strategy, and limitations.
3. **Prefer deterministic behavior.** Use explicit rules and reproducible calculations where possible. Make model-dependent behavior identifiable.
4. **Protect users.** Never commit credentials, authentication state, private screenshots, personal data, or real user session artifacts.
5. **Add tests.** New rule behavior should include focused tests for normal cases, edge cases, and invalid input.
6. **Keep changes scoped.** Avoid unrelated refactors in feature pull requests.

## Pull requests

- Explain the problem and the intended change.
- List the tests actually run and their results.
- Call out behavior changes, platform limitations, and new dependencies.
- Include screenshots only when they are safe to publish and materially help explain a UI change.

By contributing, you agree that your contributions are submitted under the repository's MIT license.
