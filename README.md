# X Follower Wrap 2027

Who follows you, what do they work on, and what turns up in their bios more often than you expected? Turn your own X followers into a **black-and-white infographic and two X drafts**. Choose the profiles you care about. The layout stays the same.

## Make your own wrap

Replace `@YOUR_HANDLE` and paste one prompt into your coding app. You can start without an Apify account. The agent will guide you through setup. Keep tokens out of chat.

### Codex

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and follow AGENTS.md.
Make my X follower wrap for @YOUR_HANDLE from scratch.
Ask which groups of my followers to feature, like founders or engineers,
and what I’d like to learn about each. Use those stats in the graphic and posts.
Use only free Apify credits and confirm the cap with me.
Save the infographic and both X drafts locally. Keep raw data private.
```

### Claude Code

```text
Clone https://github.com/dravisha/x-follower-wrap-2027 and read CLAUDE.md and AGENTS.md.
Build my X follower wrap for @YOUR_HANDLE.
Ask which groups of my followers to feature, like writers or designers,
and what stats I’d like to see for each in the graphic and posts.
Guide me through the Apify API using free credits only. Confirm the cap.
Research those groups and save my infographic and both X drafts locally.
```

The agent will ask **“Which groups of your followers should I focus on, and what would you like to know about each?”** Your answers determine which stats appear in the graphic and X drafts. Try one of these questions or say “surprise me.”

- *Founders, investors and engineers.* How much funding can we verify? Which teams are represented?
- *Writers, designers and educators.* How many mention newsletters, product design or teaching online?
- *Musicians and filmmakers.* How many have released an album or screened at a festival? Check public credits.

**The default is [Apify’s API](docs/APIFY.md) using free credits.** [Apify Free](https://apify.com/pricing) currently includes $5 in monthly usage with no credit card required. [Create an account](https://console.apify.com/sign-up) if needed, then [set up a token](docs/APIFY.md#2-use-the-api) in your own terminal. The workflow checks the balance, caps the run, and stops if it cannot confirm the free plan. Costs and available profiles vary. An Apify actor processes your public handle and follower profiles. No X password or cookies are needed.

**Already have a file?** Add “Use my existing export at [path]. Skip collection.” Or [download the ZIP](https://github.com/dravisha/x-follower-wrap-2027/archive/refs/heads/main.zip), unzip it, open `index.html`, and choose your JSON or CSV. The preview works offline. No installs.

**Prefer to skip Apify?** Add “Do not use Apify.” The agent can use an existing export or the [official X API](docs/X-API.md) with your approval. X developer access and charges may apply.

## What you get

<img src="docs/preview.png" width="560" alt="Fictional example of a monochrome follower wrap with bio percentages, keywords, company funding, VC assets and tech team logos">

This example is fictional. Your graphic starts with your own data. The [research guide](docs/RESEARCH.md) explains how the agent can add verified details. Founder funding and VC assets are separate measures. A company mention alone cannot establish employment.

## Run it yourself

1. Follow the [Apify guide](docs/APIFY.md) to collect your followers or use an existing file.
2. Open `index.html` in Chrome or Edge. Choose your file and optionally enter up to three groups. For richer breakdowns, load [a highlights file](docs/RESEARCH.md) instead.
3. Choose **Generate my wrap**. Review the counts and save the PNG and drafts. Nothing gets posted.

For the command line, use Node.js 20+ and Chrome or Edge. The collectors need Python 3.10+. Run these commands from the project folder.

```sh
npm ci --ignore-scripts
npm run demo
npm run wrap -- --input private/followers.json --out private/mine
```

The demo needs no API token. If there’s no local Chrome or Edge, run `npx playwright-core install chromium`. Each output directory must be new. It contains `wrap.png` (2048 × 2560), `post.txt`, `post-long.txt` and `summary.json`. To try a different audience, add `--highlights examples/creative.json` and use a fresh output folder. See [how the counts work](docs/RESEARCH.md#how-the-counts-work) and [tests and asset credits](docs/DEVELOPMENT.md).

Keep exports, research and output under `private/`. Review any text and small groups before sharing. Avoid uploading your raw follower list to chat or GitHub.
