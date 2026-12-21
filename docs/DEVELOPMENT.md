# Development

Run from the project root with Node.js 20+ and Python 3.10+.

```sh
npm ci --ignore-scripts
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
npm run demo
node tests/wrap-smoke.cjs
```

The tests use invented records and mocked APIs. They never launch a scraper. The demo renders through an installed Chrome, Edge or Playwright Chromium. To rerun it, choose a fresh folder with `node scripts/generate.cjs --demo --out private/another-demo`.

The smoke tests generate a fictional wrap and a custom CSV wrap, including PDF, image, drafts and summary. They need an installed browser. The static page uses local scripts and assets. The CLI prints the same HTML report using Chromium, preserving selectable text. The command-line renderer passes only the aggregate model to a headless browser. No remote font service, analytics or AI API is needed for rendering.

## Credits

- [Inter](https://github.com/rsms/inter) comes from the Latin variable font in `@fontsource-variable/inter` 5.3.2. See the [SIL Open Font License](../assets/Inter-LICENSE.txt).
- [Vector paths and sources](../assets/marks-sources.json) come from Simple Icons 11.15.0 ([CC0](../assets/Simple-Icons-LICENSE.md)) and Lobe Icons 1.107.0 ([MIT](../assets/Lobe-Icons-LICENSE.txt)). Marks identify the corresponding teams and remain subject to their owners’ trademark rights.
- Playwright Core powers the optional headless renderer. The browser-only path has no package installation step.
