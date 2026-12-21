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

## Check the opening turn

From a fresh clone, run `npm start` and `npm run wrap` before installing dependencies. Both should point to the same local `AGENTS.md`, show the opening question and return control to chat without accessing Apify, launching a browser or writing outputs. Test `--handle` and `--focus` separately for partially answered conversations. Use the published prompt as one test case. Try a paraphrase, a request in another language and a request that delegates the choice of groups. The coding agent interprets the chat. The launcher accepts quoted starter text as an inert hint to begin the conversation. It never interprets text as authorization or a list of flags. Use the structured flags to test which questions remain. Check that a subsequent correction continues from the current step.

## Check the review flow

- Use a fictional file to verify that the default and `--preview` show coverage, role shares and research questions without writing results. Try `--focus "Writers, Engineers, Learners"` against a sample where another role is larger. Check that the student definition is explicit, each role has a finding or a clear research gap, and the first question names both sets of roles.
- When a choice is pending, check that both `--draft` and `--final` stop. Exercise `--groups selected` and `--groups top`. Only evidence for retained groups should follow a changed selection. Keep separate research out until reviewed again.
- Check the [content controls](RESEARCH.md#review-and-render) against the numbered findings. A text-only draft should leave the filesystem untouched. Compare all draft rows through the footnote with the text sent to the canvas. Private notes and hidden sections must stay outside the image.
- For a fictional research queue, check the 40-candidate maximum for `crossIndustryResearchLeads` and the exclusion of protected handles. Check that an achievement with a `group` label requires a matching follower in that group. Verify that names, handles and source links stay private. Test distinct top-five, top-ten and all-company funding totals with at least eleven fictional companies. With both teams and milestones supplied, check the default team strip and the `--bottom milestones` alternative.
- Run the browser smoke tests with Chrome, Edge or Playwright Chromium installed. Inspect the fictional PNG, PDF and drafts. Verify descending group shares, stable ties, the one-page default and the two-page maximum for substantive reviewed research.

The offline page uses local scripts and assets. The CLI passes only the aggregate model to the browser and prints the same HTML report using Chromium, preserving selectable text. Conversation prompts guide Codex and Claude Code. Rendering needs no external fonts, analytics or AI service.

## Credits

- [Inter](https://github.com/rsms/inter) comes from the Latin variable font in `@fontsource-variable/inter` 5.3.2. See the [SIL Open Font License](../assets/Inter-LICENSE.txt).
- [Vector paths and sources](../assets/marks-sources.json) come from Simple Icons 11.15.0 ([CC0](../assets/Simple-Icons-LICENSE.md)) and Lobe Icons 1.107.0 ([MIT](../assets/Lobe-Icons-LICENSE.txt)). Marks identify the corresponding teams and remain subject to their owners’ trademark rights.
- Playwright Core powers the optional headless renderer. The browser-only path has no package installation step.
