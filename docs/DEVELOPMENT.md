# Development

Run from the project root with Node.js 20+ and Python 3.10+.

```sh
npm ci --ignore-scripts
npm test
npm run eval
python3 -m unittest discover -s tests -p 'test_*.py'
npm run demo
node tests/wrap-smoke.cjs
node tests/browser-logos.cjs
```

The tests use invented records and mocked APIs. They never launch a scraper. The CLI tries Chrome, Edge or Playwright Chromium first. If startup fails, the local renderer uses the same artwork and report content. Layout errors still stop the export. Use `--renderer local` or `--renderer browser` to check each path separately. To rerun it, choose a fresh folder with `node scripts/generate.cjs --demo --out private/another-demo`.

## Evaluate the workflow

`npm run eval` runs sixteen offline scenarios with invented records. They check role ranking, sparse inputs, misleading bios, research questions, evidence and capital totals across outputs. Eight editorial scenarios exercise headline selection, audience ordering, publication and chart comparisons, ties, reading order, distinct topics, reviewed workplaces, post consistency and rejected filler. A failure names the scenario and returns a nonzero exit code. These checks do not call a model or establish that a web source is accurate.

To evaluate an actual coding agent, rehearse the published English starter with fictional data in an isolated checkout. Disable external collection and use `--fictional` with your sample inputs. Keep everything under `private/`. Capture the final assistant reply at each step as a string in `private/messages.json`. Use the keys `opening`, `comparison`, `draft` and optionally `delivery`. Use the first group comparison, even if a later correction is better. Use the full draft that the user approved.

```sh
npm run eval:chat -- --messages private/messages.json --comparison private/comparison.txt --draft private/infographic.txt
```

Add `--post private/final/post.txt` when the final reply quotes the tweet. Use the correct file paths for the session. The checker prints check names only. It checks the opening, the order and first finding of each group, pending choices, the complete saved preview and the optional quoted post. Exit code 1 means review the flagged checks. Exit code 2 means the inputs could not be scored.

This is a strict English text comparison. A good paraphrase can be flagged. Read flagged replies before drawing conclusions. Compare models with the same data, prompts, evidence and user decisions. Track each missed step separately. Have a person judge whether the lead is surprising, whether a second chart adds anything and whether they would share the result. Inspect privacy, factual accuracy, visual quality and the actual pause for approval separately.

## Check the opening turn

From a fresh clone, run `npm start` and `npm run wrap` before installing dependencies. Both should point to the same local `AGENTS.md`, show the opening question and return control to chat without accessing Apify, launching a browser or writing outputs. Test `--handle` and `--focus` separately for partially answered conversations. Use the published prompt as one test case. Try a paraphrase, a request in another language and a request that delegates the choice of groups. The coding agent interprets the chat. The launcher accepts quoted starter text as an inert hint to begin the conversation. It never interprets text as authorization or a list of flags. Use the structured flags to test which questions remain. Check that a subsequent correction continues from the current step.

## Check the review flow

- Use a fictional file to verify that the default and `--preview` show coverage, role shares and research questions without writing results. Try `--focus "Writers, Engineers, Learners"` against a sample where another role is larger. Check that the student definition is explicit, each role has a finding or a clear research gap, and the first question names both sets of roles.
- When a choice is pending, check that both `--draft` and `--final` stop. Exercise `--groups selected` and `--groups top`. Only evidence for retained groups should follow a changed selection. Keep separate research out until reviewed again.
- Check the [content controls](RESEARCH.md#review-and-render) against the numbered findings. A text-only draft without `--review-file` should leave the filesystem untouched. With the flag, only the review copy should be saved. Compare all draft rows through the footnote with the text sent to the canvas. Private notes and hidden sections must stay outside the image.
- For a fictional research queue, check the 40-candidate maximum for `crossIndustryResearchLeads` and the exclusion of protected handles. Check that an achievement with a `group` label requires a matching follower in that group. Verify that names, handles and source links stay private. Test distinct top-five, top-ten and all-company funding totals with at least eleven fictional companies. With both teams and milestones supplied, check the default team strip and the `--bottom milestones` alternative.
- Run the browser smoke tests with Chrome, Edge or Playwright Chromium installed. Inspect the fictional PNG, PDF and drafts. Verify descending group shares, stable ties, the one-page default and the two-page maximum for substantive reviewed research.

The offline page uses local scripts and assets. The CLI passes only the aggregate model to the browser and prints the same HTML report using Chromium, preserving selectable text. Conversation prompts guide Codex and Claude Code. Rendering needs no external fonts, analytics or AI service.

## Workplace regression checks

The tests use synthetic bios, public brand names and mocked image responses. Swap the ranking, exclude a former affiliation, include a protected profile and verify the exact top ten in the draft, PNG and PDF. Check a missing mark, an offline run, mixed evidence and an unrecognized handle. Keep the pinned Simple Icons version in the lockfile, browser URL, content security policy and browser test in sync.

## Credits

- [Simple Icons 16.41.0](https://www.npmjs.com/package/simple-icons/v/16.41.0) provides the expanded icon catalog. Additional artwork can come from [Sarvam AI](https://www.sarvam.ai/brand-guidelines) and public site icons. The project does not redistribute the downloaded company images.

- [Inter](https://github.com/rsms/inter) comes from the Latin variable font in `@fontsource-variable/inter` 5.3.2. See the [SIL Open Font License](../assets/Inter-LICENSE.txt).
- [Vector paths and sources](../assets/marks-sources.json) come from Simple Icons 11.15.0 ([CC0](../assets/Simple-Icons-LICENSE.md)) and Lobe Icons 1.107.0 ([MIT](../assets/Lobe-Icons-LICENSE.txt)). Marks identify the corresponding teams and remain subject to their owners’ trademark rights.
- The browser-free path uses @napi-rs/canvas for images and PDFKit with fontkit for selectable PDF text. The bundled Inter font has Latin coverage. Use a browser with matching system fonts for other scripts.
- Playwright Core powers the optional headless renderer. The browser-only path has no package installation step.
