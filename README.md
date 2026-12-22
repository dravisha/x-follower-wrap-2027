# X Follower Wrap 2027

Who follows you on X? What have they built, published or discovered? Turn your followers’ bios into a **black-and-white infographic, a one-page report and two X drafts**. A second page appears only when there’s enough verified research to deserve it.

## Make your own wrap

Ask **Codex or Claude Code** in your own words, or paste this prompt.

```text
Clone and run https://github.com/dravisha/x-follower-wrap-2027 with free Apify credits only. Ask for my handle and which groups of followers I’m curious about. Turn the surprises into a PDF, graphic and punchy tweet.
```

The default route needs a free Apify account. Allow several minutes for collection. Checking individual achievements can take longer, depending on the audience and the sources.

You can paste your X profile link. Say **“you decide”** to delegate the editorial choices and still approve the graphic before rendering. For a quick first look, ask for **“a bio preview first”**. Your agent can use the same export for the full wrap.

**For coding agents** — When someone asks for their own wrap, read [AGENTS.md](AGENTS.md) in this checkout, even if you just cloned it. Start in chat with whichever answers are missing. The wording can vary. If the user has already provided their X handle and follower interests, continue directly. Follow their answers and later changes without restarting.

`npm start` shows the opening guidance without installing dependencies or collecting data. The conversation happens in the coding app. If you use Apify, it and a third-party scraper process your public handle and follower profiles.

[See the conversation flow](docs/conversation.svg)

## How it works

1. **Start with two answers.** Give your X handle and up to three types of followers, like engineers, founders and investors. You can also say “surprise me.”
2. **Your agent collects the bios.** It handles Apify sign-in or Free signup, checks the remaining balance and estimates the cost. You step in only when a step needs you or the requested collection won’t fit.
3. **Compare follower profiles.** See your chosen groups and any larger matches, each with a percentage and a finding or research lead. If writers outnumber investors, for example, you can feature engineers, founders and investors, switch to engineers, writers and founders or choose a mix.
4. **Choose what to investigate.** Answer four or five questions based on the results, fewer for sparse data. For founders, you might compare the top five companies by funding. For musicians, you might look up their biggest chart hits.
5. **Check the evidence.** Your agent looks for weak claims, missing evidence and repeated statistics before showing the draft. Review verified accomplishments for each group and unexpected finds across other industries. Personal names stay private unless you opt in.
6. **Review the full infographic in text.** See every heading, chart label, value, caption, logo name and footnote in chat and in a saved text file. The renderer checks the image text against that file. Ask for changes or swap in another verified fact. Once you approve the revised text, the agent creates the infographic, PDF and two X drafts.

<img src="docs/preview.png" width="560" alt="Fictional follower wrap with ranked follower groups, company funding, VC assets and team logos">

This example uses fictional profiles. The headline follows the strongest supported story, even when it comes from a smaller group. The audience shares stay in descending order.

A funding table, a filmography and a list of cited papers each have their own layout. With [reviewed credits](docs/WORKS.md), the wrap can show a film’s worldwide gross, a track’s peak on a named chart or a paper’s citation count on a specific date. A professional label in a bio cannot establish those facts.

**Where my followers work** shows up to ten [company logos](docs/RESEARCH.md#automatic-company-logos), ranked by how many distinct public profiles describe a current role there. The lineup changes with your audience. The agent checks ambiguous names, and the draft distinguishes self-reports from reviewed affiliations. A company mention alone cannot establish employment.

The CLI uses a local icon catalog and can look up additional marks from a public company domain. A logo provider can see the requested brand or domain. Bios and handles stay out of those requests. Use `--logos offline` to restrict artwork to local sources, or `--logos off` to skip it.

## Want a stronger draft?

First check the file and the sources. Missing bios, mixed identities and unverified career claims need better evidence. If the facts are solid but the writing is flat, ask for three different openings using only the approved facts. Keep the one you’d share.

For a harder editorial review, try an available higher-reasoning GPT model in [Codex](https://developers.openai.com/codex/models/) or [Claude Opus in Claude Code](https://code.claude.com/docs/en/model-config). A second opinion can come from either family. Availability and cost depend on your plan. Use only the anonymized facts you’ve approved when moving between tools. The calculations and graphics run locally with no model subscription.

## Get the follower data

The [Apify API](docs/APIFY.md) is the default. Your agent uses an existing local token or signs in through [Apify Console](https://console.apify.com/) with browser access. It can create a Free account with your authorization and browser access. Complete any private login or verification step directly on the site. Keep passwords, tokens and codes out of chat.

The ceiling is the smallest of your own limit, your unused [Free allowance](https://apify.com/pricing) and $5. If the balance falls short, you can approve a sample within the remaining credit or wait for renewal. Paid plans are a separate choice you make yourself. The agent never buys credits or upgrades your account.

To skip Apify, say so in the prompt. The agent can use the [official X API](docs/X-API.md) with approval for any charges. If you supply a matching export with bios, the agent can skip collection entirely.

## Run it yourself

### In a browser

1. [Download the ZIP](https://github.com/dravisha/x-follower-wrap-2027/archive/refs/heads/main.zip), unzip the project and open `index.html` in Chrome or Edge. Choose your CSV or JSON with follower bios.
2. Enter up to three comma-separated groups or load a [highlights file](docs/RESEARCH.md). Choose **Review my audience**.
3. Compare the suggested groups when prompted. Review the full infographic text and adjust the options before approving the image. Save the PNG and drafts. For the PDF, select **Print report / Save as PDF** and use Letter paper with browser headers and footers turned off.

The browser works offline by default without installation. To expand the built-in artwork, open **Include custom research and team logos** and select **Look up additional company logos online**. The coding agents also support finding the official domains of companies missing from the catalog.

### On the command line

Use Node.js 20+. A browser is optional for CLI exports. Python 3.10+ is needed for collection. Run from the project folder.

```sh
npm ci --ignore-scripts
node scripts/generate.cjs --input private/followers.json --handle YOUR_HANDLE --focus "Engineers, Founders, Investors" --preview
```

For a fictional example only, run `npm run demo`. It needs no token. Real data defaults to a preview that writes no files. After choosing your groups, follow the [draft and final commands](docs/RESEARCH.md#review-and-render). The CLI uses a local renderer when a browser cannot start. Pass `--renderer local` to skip the browser entirely. For labels outside the bundled Latin font, use Chrome or Edge with a compatible font.

Each new output folder contains `report.pdf` (1–2 pages), `wrap.png` (2048 × 2560), `post.txt`, `post-long.txt` and `summary.json`. Keep exports, research and results under `private/`. Nothing gets posted. See [how the counts work](docs/RESEARCH.md#how-the-counts-work) and [tests and asset credits](docs/DEVELOPMENT.md).

## Check the quality

Run `npm run eval` for sixteen offline scenarios using invented data. You can also [check a saved conversation](docs/DEVELOPMENT.md#evaluate-the-workflow) against the exact comparison and infographic draft. Neither check needs an API key or Apify credits.
