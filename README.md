# X Follower Wrap 2027

Who follows you on X? What have they built, published or discovered? Turn your followers’ bios into a **black-and-white infographic, a one-page report and two X drafts**. A second page appears only when there’s enough verified research to deserve it.

[See how the conversation works, from your first answer to the finished wrap](docs/conversation.svg)

## Make your own wrap

Paste one prompt into your coding app. Your agent will collect the profiles and check the free balance for you. Account setup needs browser access. Apify and a third-party scraper process your public handle and follower profiles.

### Codex

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and follow AGENTS.md.
Ask for my X handle and which types of followers I want to learn about.
Sign in to Apify or create a Free account for me if needed. Check my balance
and collect my followers using only available free credits, up to $5.
Show a finding for each profile group I chose and any larger ones you find.
Ask which to feature and what to investigate. Verify the highlights.
Show me the full infographic in text and wait for approval before generating
the image, PDF and X drafts. Keep results private.
```

### Claude Code

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and follow CLAUDE.md and AGENTS.md.
Ask for my X handle and which types of followers I want to learn about.
Sign in to Apify or create a Free account for me if needed. Check my balance
and collect my followers using only available free credits, up to $5.
Show a finding for each profile group I chose and any larger ones you find.
Ask which to feature and what to investigate. Verify the highlights.
Show me the full infographic in text and wait for approval before generating
the image, PDF and X drafts. Keep results private.
```

## How it works

1. **Start with two answers.** Give your X handle and up to three types of followers, like engineers, founders and investors. You can also say “surprise me.”
2. **Your agent collects the bios.** It handles Apify sign-in or Free signup, checks the remaining balance and estimates the cost. You step in only when a step needs you or the requested collection won’t fit.
3. **Compare follower profiles.** See your chosen groups and any larger matches, each with a percentage and a finding or research lead. If writers outnumber investors, for example, you can feature engineers, founders and investors, switch to engineers, writers and founders or choose a mix.
4. **Choose what to investigate.** Answer four or five questions based on the results, fewer for sparse data. For founders, you might compare the top five companies by funding. For musicians, you might look up their biggest chart hits.
5. **Check the evidence.** Review verified accomplishments for each group and unexpected finds across other industries. Personal names stay private unless you opt in.
6. **Review the full infographic in text.** Read every heading, chart label, value, caption, logo name and footnote before the image is made. Ask for changes or swap in another verified fact. Once you approve the revised text, the agent creates the infographic, PDF and two X drafts.

<img src="docs/preview.png" width="560" alt="Fictional follower wrap with bio percentages, keywords, company funding, VC assets and team logos">

This example uses fictional profiles. [Verified highlights](docs/RESEARCH.md) depend on the available evidence. A company mention alone cannot establish employment.

## Want a stronger draft?

First check the file and the sources. Missing bios, mixed identities and unverified career claims need better evidence. If the facts are solid but the writing is flat, ask for three different openings using only the approved facts. Keep the one you’d share.

For a harder editorial review, try an available higher-reasoning GPT model in [Codex](https://developers.openai.com/codex/models/) or [Claude Opus in Claude Code](https://code.claude.com/docs/en/model-config). A second opinion can come from either family. Availability and cost depend on your plan. Use only the anonymized facts you’ve approved when moving between tools. The calculations and graphics run locally with no model subscription.

## Get the follower data

The [Apify API](docs/APIFY.md) is the default. Your agent uses an existing local token or signs in through [Apify Console](https://console.apify.com/). It can create a Free account with your authorization and browser access. Complete any private login or verification step directly on the site. Keep passwords, tokens and codes out of chat.

The ceiling is the smallest of your own limit, your unused [Free allowance](https://apify.com/pricing) and $5. If credits run out, you can accept a sample, wait for renewal or review paid plans yourself. The agent never buys credits or upgrades your account.

To skip Apify, say so in the prompt. The agent can use the [official X API](docs/X-API.md) with approval for any charges. If you supply a matching export with bios, the agent can skip collection entirely.

## Run it yourself

### In a browser

1. [Download the ZIP](https://github.com/dravisha/x-follower-wrap-2027/archive/refs/heads/main.zip), unzip the project and open `index.html` in Chrome or Edge. Choose your CSV or JSON with follower bios.
2. Enter up to three comma-separated groups or load a [highlights file](docs/RESEARCH.md). Choose **Review my audience**.
3. Compare the suggested groups when prompted. Review the full infographic text and adjust the options before approving the image. Save the PNG and drafts. For the PDF, select **Print report / Save as PDF** and use Letter paper with browser headers and footers turned off.

The browser works offline without installation. Codex and Claude Code provide the conversation and can check outside sources. The browser uses only the files you supply.

### On the command line

Use Node.js 20+ and Chrome or Edge. Python 3.10+ is needed for collection. Run from the project folder.

```sh
npm ci --ignore-scripts
npm run demo
node scripts/generate.cjs --input private/followers.json --handle YOUR_HANDLE --focus "Engineers, Founders, Investors" --preview
```

The fictional demo needs no token. Real data defaults to a preview that writes no files. After choosing your groups, follow the [draft and final commands](docs/RESEARCH.md#review-and-render). If you don’t have Chrome or Edge, run `npx playwright-core install chromium`.

Each new output folder contains `report.pdf` (1–2 pages), `wrap.png` (2048 × 2560), `post.txt`, `post-long.txt` and `summary.json`. Keep exports, research and results under `private/`. Nothing gets posted. See [how the counts work](docs/RESEARCH.md#how-the-counts-work) and [tests and asset credits](docs/DEVELOPMENT.md).
