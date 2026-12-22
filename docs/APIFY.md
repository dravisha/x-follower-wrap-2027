# Get your X followers from Apify

Start with a public X handle or direct profile link. Quote links in shell commands. The exporter extracts the username locally. Codex or Claude Code should handle setup, check the available Free balance and collect the profiles. The agent needs a local token or browser access to Apify Console. No X password or cookies are needed. Apify and the third-party scraper process the public handle and profiles. The analysis runs locally.

## 1. Check your free credits

**Agent workflow.** Use the handle already provided, or ask for it if missing. Don’t ask about an export, an Apify account or a balance up front. If the user has already supplied usable profiles or a completed run, reuse them. Respect a request to skip Apify.

1. Read the displayed follower count on X if available. Check for an existing matching run before spending any credits. Avoid duplicate work, including a new run to resolve a permissions problem.
2. From the project root, run the following read-only check with Python 3.10+. It uses the existing local `APIFY_TOKEN` without printing it. Replace `25000` with the displayed follower count (for example `11.5K` or `11,500`), or omit `--expected-followers 25000` if the count is unknown. No files or runs are created.

```sh
python3 scripts/apify.py --check-credit --json --expected-followers 25000
```

3. On success, use a positive `creditUsd` directly as `--credit-usd` in [step 2](#2-use-the-api). If `capacity` is zero, stop before collection. The script reads the [plan](https://docs.apify.com/api/v2/users-me-get), [current usage](https://docs.apify.com/api/v2/users-me-limits-get) and Actor pricing. It rounds available dollars down to cents. `capacity` estimates the maximum profiles covered, and `minimumCapUsd` estimates the minimum ceiling for the requested count. `fits` compares that minimum with available credit. Without a count, the last two values are `null`. A positive estimate never overrides a lower user limit or authorizes spending. Omit `--json` for a human-readable check.
4. If no usable token is available, open [Apify Console](https://console.apify.com/) in the user’s browser. Reuse a signed-in session or sign in through the site. If the user needs a new account and has authorized creation, [create an Apify Free account](https://console.apify.com/sign-up) with their chosen identity. Do not add payment details, start a paid trial or upgrade the plan. Account setup runs in the browser. The Python script never registers an account.
5. In Console, check **Billing** yourself. Verify the Free plan, remaining monthly allowance, usage limit and any running jobs in the correct account. Check the [Actor’s current Free price](https://apify.com/arjun_code/x-twitter-followers-followings-scraper/pricing). If the account is paid or the remaining Free balance cannot be confirmed, stop. If no token is available, use [step 3](#3-console-alternative-without-a-token) directly. An API token is optional for Console collection.
6. Ask for help only on the specific step you cannot complete, such as choosing an identity, consenting to new terms, completing a login or verifying an email. Let the user perform private steps directly on the site, then resume and check the balance yourself. Never request passwords, verification codes or tokens in chat. If neither API nor browser access can verify the plan or credit, ask only for the missing information and pause collection.

**Before starting**, explain that Apify and the scraper process the public profiles. Share the handle, estimated cost, scope and cap. Reuse existing authorization for the same scope and cap. Get consent if needed, including before collecting a smaller sample in place of the full request. Use the lowest of the authorized ceiling, remaining free credit and $5. Allow for any other jobs and additional startup costs. Never run parallel scrapers or automatically start another run.

For example, at $0.15 per 1,000 profiles plus a $0.00005 startup charge, a fresh $5 balance covers up to **33,333 profiles**. Actual costs depend on current rates and start charges. If credit is short, offer a smaller sample or wait for renewal. [Plan options](https://apify.com/pricing) are available for users to review independently. The agent must never purchase credits or change the plan.

## 2. Use the API

Use the existing token when it works. With a limited token, check **Allow this token to access default run storages** before spending credits. A successful balance check verifies access to pricing and usage. It cannot check download permissions. If permissions are uncertain, use Console.

Preview the request with the actual handle and count. The preview makes no network requests.

```sh
python3 scripts/apify.py YOUR_HANDLE --limit 0 --expected-followers 25000 --output private/followers.json
```

**Only after authorization**, use the balance from step 1 in place of `4.50` and set `--max-usd` to the approved ceiling. The following example has a $4 cap. It starts one real run.

```sh
python3 scripts/apify.py YOUR_HANDLE --limit 0 --expected-followers 25000 --credit-usd 4.50 --max-usd 4.00 --output private/followers.json --confirm
```

The script rechecks the Free account, unused balance and pricing, then sets [`maxTotalChargeUsd`](https://docs.apify.com/api/v2/actors-runs-post). For `--limit 0`, omitting `--max-usd` uses the lowest of the supplied balance, rechecked balance and $5. Only omit it when that entire ceiling is authorized. The check cannot reserve credit against concurrent jobs.

If estimated capacity falls short, the script stops. A positive `--limit` always requires an explicit `--max-usd`. Use `--allow-partial` only for an authorized sample when the count is unknown or the target exceeds the current cap. The script still checks the plan, pricing model and cap. If individual event rates are unavailable, verify them in Console before proceeding.

### Optional limited token setup

Use this route when the user prefers API access and a token is needed. Otherwise, continue in Console. In **Settings → API & Integrations**, create a [limited token](https://docs.apify.com/account/api-tokens/limited-permissions) only with authorization.

1. Grant read access to the plan and usage.
2. Allow reading and running `arjun_code/x-twitter-followers-followings-scraper`. Add **List runs** to recover a run started with a different token.
3. Enable [**Allow this token to access default run storages**](https://docs.apify.com/account/api-tokens/limited-permissions#default-run-storages).

Keep the token out of project files, command arguments, screenshots and chat. If secret entry must happen in the user’s terminal, use `--prompt-token` there. For Bash or Zsh, the user can alternatively set a hidden value in the same session running the check, then `unset APIFY_TOKEN` when finished.

```sh
printf 'Apify token (hidden): '
read -rs APIFY_TOKEN
export APIFY_TOKEN
printf '\n'
python3 scripts/apify.py --check-credit
```

The downloader checks the number of rows against the [dataset items API’s pagination total](https://docs.apify.com/api/v2/dataset-items-get). It accepts short pages and stops without publishing a file if it detects repeated pages or an incomplete download. A complete download covers what the Actor collected. The account’s displayed follower count can still differ.

### Why did the export stop with free credits left?

Each run has its own cost ceiling. For example, at $0.00015 per profile and a $0.00005 start fee, a $3 cap fits **19,999 profiles**. The next profile would bring the charge to $3.00005. For 25,000 followers at those prices, the estimated minimum ceiling is $3.76. The check uses the live Free rates before collection.

A small shortfall of up to 1% against the displayed count can reflect rounding or changes during collection. The script asks you to check coverage. Larger shortfalls, hitting a row limit, or falling short at the spending cap trigger a sample warning. Reaching the expected count near a spending cap still warrants checking for truncation. Check **Console → Runs** for the input limits, charges and log. A count alone cannot tell you why collection ended. Recovering an existing run downloads only the rows already collected. Add `--expected-followers` to check them against the displayed count. Starting another run can charge for the same profiles again.

### Recover an existing run without spending credits again

If you see **HTTP 403**, a download error or an interruption, check Apify Console → **Runs** first. An interrupted client can leave the scraper running. Keep the run ID private.

- For a successful run, enable default run storage access on the original token. If using a replacement token, grant it **List runs** for this Actor as well. You can also [download the existing dataset](https://docs.apify.com/storage/dataset) from Console.
- If the run is still active, let it finish. If it failed or hit the spending cap, inspect the log and any partial results in Console.
- If there is no run, check your plan, usage and Actor permissions before attempting a new collection.

To download the same successful run, set your token again and choose a fresh output path. This Bash or Zsh command prompts for the ID to keep it out of shell history. It never starts another run.

```sh
printf 'Existing run ID (hidden): '
read -rs RUN_ID
printf '\n'
python3 scripts/apify.py --run-id "$RUN_ID" --output private/recovered.json --confirm
unset RUN_ID APIFY_TOKEN
```

## 3. Console alternative without a token

The agent can complete collection directly in [Apify Console](https://console.apify.com/) when browser access is available. Confirm the Free plan, remaining credit and price as described in step 1. Open [Export X (Twitter) Followers & Following](https://apify.com/arjun_code/x-twitter-followers-followings-scraper). Under **Run options**, set [Maximum cost per run](https://docs.apify.com/actors/monetize/pay-per-event) to the authorized cap. Stop if the ceiling cannot be enforced.

In **Input**, switch to **JSON**, replace the example with this [Actor input](https://apify.com/arjun_code/x-twitter-followers-followings-scraper/input-schema) and replace `YOUR_HANDLE` with the user’s handle without `@`.

```json
{
  "screenNames": ["YOUR_HANDLE"],
  "relationshipType": "followers",
  "maxItemsPerUser": 0,
  "maxProfilesScannedPerUser": 0,
  "includeRawUser": false
}
```

- For a sample, use the agreed positive count in `maxItemsPerUser`. For a full request, use `0`. To skip protected profiles when requested, add `"visibility": "public"`. The default scan limit of 20,000 applies only to filtered runs.
- Once authorized, select **Start** once. Check status, log, charges and row count. A timeout, spending cap or X’s available results can leave a partial snapshot. Verify that `source_screen_name` matches the requested account and `relationship_type` is `followers`.
- Open the [dataset](https://docs.apify.com/storage/dataset), select **Export → JSON → Download**, and save the result under the ignored `private/` directory. Under **Select fields**, retain `status`, `source_screen_name`, `relationship_type`, `user_id`, `screen_name`, `name`, `description` and `protected`. Avoid resaving the export in a spreadsheet, which can round long IDs.

## 4. Open your wrap

The agent should continue directly to [analysis and research](../AGENTS.md), comparing imported profiles against the dataset and expected count. Flag any sample or coverage gaps. For a browser-only wrap, open `index.html` and select the saved JSON.

Keep [Apify storage access](https://docs.apify.com/account/collaboration/general-resource-access) restricted. Keep raw files and run links private. Review the graphic and text before sharing.
