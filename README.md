# X Follower Wrap 2027

Who follows you, what do they work on, and what turns up in their bios more often than you expected? Get a **detailed PDF, a black-and-white infographic and two X drafts** from your own follower data. Choose the groups you’re curious about and see which patterns emerge.

## Make your own wrap

Replace `@YOUR_HANDLE` and paste one prompt into your coding app. You can start without an Apify account. The agent will guide you through setup. Keep tokens out of chat.

### Codex

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and follow AGENTS.md.
Make my X follower wrap for @YOUR_HANDLE from scratch.
Ask which groups of followers I’m curious about. Compare them with
the rest of my audience and look for patterns I wouldn’t think to check.
Use only free Apify credits and confirm the cap with me.
Save a detailed PDF, a monochrome infographic, a punchy tweet and a
longer post locally. Verify the numbers and keep raw data private.
```

### Claude Code

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and read CLAUDE.md and AGENTS.md.
Build my X follower wrap for @YOUR_HANDLE. Ask which groups of followers
I’d like to explore, then find out what sets them apart from the rest.
Use only free Apify credits and confirm the cap with me.
Turn the strongest findings into a detailed PDF, a black-and-white graphic,
a sharp tweet and a longer post. Check your work and save everything locally.
```

The agent will ask **“Which groups of your followers are you most curious about?”** You can simply name a few groups or say “surprise me.” You don’t need to choose the stats ahead of time.

For example, you might discover that a term appears twice as often in designers’ bios as it does elsewhere. The report shows the counts behind the comparison. If you’re interested in the founders who follow you, the agent can also check public funding disclosures.

**The default is [Apify’s API](docs/APIFY.md) using free credits.** [Apify Free](https://apify.com/pricing) currently includes $5 in monthly usage with no credit card required. [Create an account](https://console.apify.com/sign-up) if needed, then [set up a token](docs/APIFY.md#2-use-the-api) in your own terminal. For a limited token, enable **Allow this token to access default run storages** so the workflow can download your results. The workflow checks the balance, caps the run, and stops if it cannot confirm the free plan. Costs and available profiles vary. An Apify actor processes your public handle and follower profiles. No X password or cookies are needed.

**Already have a file?** Add “Use my existing export at [path]. Skip collection.” Or [download the ZIP](https://github.com/dravisha/x-follower-wrap-2027/archive/refs/heads/main.zip), unzip it, open `index.html`, and choose your JSON or CSV. The preview works offline. No installs.

**Prefer to skip Apify?** Add “Do not use Apify.” The agent can use an existing export or the [official X API](docs/X-API.md) with your approval. X developer access and charges may apply.

## What you get

<img src="docs/preview.png" width="560" alt="Fictional example of a monochrome follower wrap with bio percentages, keywords, company funding, VC assets and tech team logos">

This example is fictional. The PDF covers themes, keywords, overlapping interests and bio lengths. It adds group comparisons and research pages when you supply those details. Your graphic starts with your own data. The [research guide](docs/RESEARCH.md) explains how the agent can add verified details. Founder funding and VC assets are separate measures. A company mention alone cannot establish employment.

## Run it yourself

1. Follow the [Apify guide](docs/APIFY.md) to collect your followers or use an existing file.
2. Open `index.html` in Chrome or Edge. Choose your file and optionally enter up to three groups. For richer breakdowns, load [a highlights file](docs/RESEARCH.md) instead.
3. Choose **Generate my wrap**. Save the PNG and drafts. Select **Print report / Save as PDF** and choose **Save as PDF** in the print dialog. Use Letter paper with browser headers and footers turned off. Nothing gets posted.

For the command line, use Node.js 20+ and Chrome or Edge. The collectors need Python 3.10+. Run these commands from the project folder.

```sh
npm ci --ignore-scripts
npm run demo
npm run wrap -- --input private/followers.json --out private/mine
```

The demo needs no API token. If there’s no local Chrome or Edge, run `npx playwright-core install chromium`. Each output directory must be new. It contains `report.pdf` (2–4 pages), `wrap.png` (2048 × 2560), `post.txt`, `post-long.txt` and `summary.json`. To try a different audience, add `--highlights examples/creative.json` and use a fresh output folder. See [how the counts work](docs/RESEARCH.md#how-the-counts-work) and [tests and asset credits](docs/DEVELOPMENT.md).

Keep exports, research and output under `private/`. Review any text and small groups before sharing. Avoid uploading your raw follower list to chat or GitHub.
