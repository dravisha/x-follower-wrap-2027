# X Follower Wrap 2027

Who follows you on X? What have they built, published or discovered? Turn your followers’ bios into a **black-and-white infographic, a one-page report and two X drafts**. A second page appears only when there’s enough verified research to deserve it.

[See how the conversation works, from your first answer to the finished wrap](docs/conversation.svg)

## Make your own wrap

Paste either prompt into your coding app. You can start from scratch or reuse an existing export.

### Codex

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and follow AGENTS.md.
Ask for my X handle and the follower groups I want to explore.
Use my export or free Apify credits only. Confirm the cap before collecting.
Show me the largest groups. Ask what to verify for each role and find
surprises outside my picks. Let me edit the facts before making the PDF,
infographic and X drafts. Keep my data private.
```

### Claude Code

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and follow CLAUDE.md and AGENTS.md.
Start with my X handle and the types of followers I want to feature.
Use my file or free Apify credits only. Confirm the cap before collecting.
Compare my picks with the largest groups and ask what to investigate.
Check a standout achievement for each group. Show me the facts for approval
before saving the wrap and X drafts locally.
```

## How it works

1. **Pick up to three groups** or say “surprise me.” Founders, engineers and investors are one option. Writers, musicians and educators work too.
2. **See who shows up.** The first scan ranks your groups by share of nonempty bios. If another role ranks higher, you’ll see both sets of percentages. Keep your picks, switch to the largest groups or choose a mix.
3. **Decide what to investigate.** Codex or Claude Code asks four or five short questions based on the results, fewer for sparse data. For each group, the agent looks for an accomplishment and a number to put it in context, like a credited film’s box office or a musician’s chart peak. It also looks beyond your chosen groups.
4. **Review the facts.** You’ll see a private shortlist explaining what stood out, then a short text draft with alternatives. Personal names stay out of shareable files unless you opt in. Tell the agent what to keep, cut or swap. After approval it generates the PDF, infographic, short tweet and longer post in the same monochrome style.

<img src="docs/preview.png" width="560" alt="Fictional follower wrap with bio percentages, keywords, company funding, VC assets and team logos">

This example uses fictional profiles. [Verified highlights](docs/RESEARCH.md) depend on the available evidence. A company mention alone cannot establish employment.

## Want a stronger draft?

First check the file and the sources. Missing bios, mixed identities and unverified career claims need better evidence. If the facts are solid but the writing is flat, ask for three different openings using only the approved facts. Keep the one you’d share.

For a harder editorial review, try an available higher-reasoning GPT model in [Codex](https://developers.openai.com/codex/models/) or [Claude Opus in Claude Code](https://code.claude.com/docs/en/model-config). A second opinion can come from either family. Availability and cost depend on your plan. Use only the anonymized facts you’ve approved when moving between tools. The calculations and graphics run locally with no model subscription.

## Get the follower data

**Starting from scratch?** The default is the [Apify API](docs/APIFY.md) on [Apify Free](https://apify.com/pricing). The plan currently includes $5 in monthly usage with no card required. The collector checks your unused free balance against the estimated cost for the follower count shown on X. The ceiling is at most $5 and can be lower. Apify and a third-party actor process the public handle and follower profiles. No X password or cookies are needed.

[Create an account](https://console.apify.com/sign-up) and [set up a limited token](docs/APIFY.md#2-use-the-api) with **Allow this token to access default run storages** enabled. Keep tokens in your terminal. If credits run out, wait for renewal or upgrade manually in Apify Console and import your file. The script never buys credits or restarts collection automatically.

**Already have a file?** Add “Use my existing export at [path]. Skip collection.” You can also [download the ZIP](https://github.com/dravisha/x-follower-wrap-2027/archive/refs/heads/main.zip) and use the offline version below.

**Prefer to skip Apify?** Add “Do not use Apify.” The agent can use an export or the [official X API](docs/X-API.md) with your approval. X developer access and charges may apply.

## Run it yourself

### In a browser

1. Unzip the project and open `index.html` in Chrome or Edge. Choose your CSV or JSON with follower bios.
2. Enter up to three comma-separated groups or load a [highlights file](docs/RESEARCH.md). Choose **Review my audience**.
3. Compare the suggested groups when prompted. Review the content before generating the graphic. Save the PNG and drafts. For the PDF, select **Print report / Save as PDF** and use Letter paper with browser headers and footers turned off.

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
