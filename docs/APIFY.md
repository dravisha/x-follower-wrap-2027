# Get your X followers from Apify

Already have a follower export? Skip to [opening your wrap](#4-open-your-wrap).

Use **one public X account you own**. Apify and a third-party scraper process the handle and follower profiles online. The wrap runs locally after download. Neither method needs X credentials or cookies. The API method requires an Apify token. The Console alternative uses your Apify sign-in.

## 1. Check your free credits

Use the [Apify Free plan](https://apify.com/pricing), currently $5 in usage credits per month. Open **Billing** in Apify Console, verify the plan is Free, and subtract this cycle’s usage from the included credits. Round down to cents and leave room for any work in progress. Recheck before each run.

**Out of credits?** You can wait for renewal or [buy more usage by upgrading your plan](https://apify.com/pricing). If you upgrade, use [Apify Console](#3-console-alternative-without-a-token), set a spending limit, and import the downloaded file locally. The script only starts runs on Free. It never purchases credits, upgrades an account or retries collection.

Open [Export X (Twitter) Followers & Following](https://apify.com/arjun_code/x-twitter-followers-followings-scraper) by `arjun_code` in Apify Console. Check your remaining credit and the [current price for your plan](https://apify.com/arjun_code/x-twitter-followers-followings-scraper/pricing).

At an example price of $0.15 per 1,000 profiles plus a $0.00005 minimum startup charge, a fresh $5 balance covers up to **33,333 profiles**. Actual costs depend on the current rates and startup charge. Check the estimate below before starting.

## 2. Use the API

With Python 3.10+ installed, open a terminal in the unzipped project. Replace `YOUR_HANDLE` with your handle and `25000` with the follower count shown on X. This preview makes **no network requests** and creates no files.

```sh
python3 scripts/apify.py YOUR_HANDLE --limit 0 --expected-followers 25000 --output private/followers.json
```

In Apify Console → **Settings → API & Integrations**, create a [limited token](https://docs.apify.com/account/api-tokens/limited-permissions). Check these settings **before starting the scraper**.

1. Grant read access to your plan and usage.
2. Under resource-specific permissions, select `arjun_code/x-twitter-followers-followings-scraper`. Allow reading and running this Actor. Add **List runs** if you need to recover a run started with a different token.
3. Turn on [**Allow this token to access default run storages**](https://docs.apify.com/account/api-tokens/limited-permissions#default-run-storages). This is off by default. With restricted storage, a run can spend credits and finish successfully while the token still cannot download the results. The balance check verifies plan, usage and pricing access. It cannot test dataset access.

Keep the token out of the project, command history and screenshots. Set it as `APIFY_TOKEN` in your terminal session. This example for Bash or Zsh prompts without displaying the token.

```sh
printf 'Apify token (hidden): '
read -rs APIFY_TOKEN
export APIFY_TOKEN
printf '\n'
```

Check your [plan and usage](https://docs.apify.com/api/v2/users-me-limits-get) and the Actor’s current Free prices. This read-only command estimates how many profiles your balance could cover and the minimum spending ceiling for your follower count, rounded up to the next cent. It starts no run.

```sh
python3 scripts/apify.py --check-credit --expected-followers 25000
```

If the agent cannot access your terminal environment, run the next command yourself with `--prompt-token` added. The script prompts in your own interactive terminal and hides the input. Never paste a token into chat.

**The next command starts a real run.** Replace `25000` and `4.50` with your follower count and remaining free credit. For `--limit 0`, the ceiling defaults to the smallest of your entered balance, the current checked balance and $5. Use `--max-usd` to set a lower ceiling. Leave room for other jobs and a higher startup fee. Each new run starts from the beginning.

```sh
python3 scripts/apify.py YOUR_HANDLE --limit 0 --expected-followers 25000 --credit-usd 4.50 --output private/followers.json --confirm
unset APIFY_TOKEN
```

The script checks your [Free plan](https://docs.apify.com/api/v2/users-me-get), [usage](https://docs.apify.com/api/v2/users-me-limits-get) and the Actor’s pricing before starting. It passes your dollar ceiling as [`maxTotalChargeUsd`](https://docs.apify.com/api/v2/actors-runs-post). It refuses paid plans and caps above $5 or either available balance. The check cannot reserve credit against concurrent runs. Open the saved JSON in [step 4](#4-open-your-wrap).

**If the cap looks too small**, the script stops before starting. If you have free credits left, you can choose a smaller sample such as `--limit 100 --max-usd 1`. A positive limit always requires an explicit dollar ceiling. If you cannot get a reliable count, replace `--expected-followers 25000` with `--allow-partial` only if you accept a sample. This flag also allows a run when the estimate falls short or individual event rates are unavailable. Free-plan, pricing-model and spending safeguards still apply.

The downloader checks the number of rows against the [dataset items API’s pagination total](https://docs.apify.com/api/v2/dataset-items-get). It accepts short pages and stops without publishing a file if it detects repeated pages or an incomplete download. A complete download covers what the Actor collected. The account’s displayed follower count can still differ.

### Why did the export stop with free credits left?

Each run has its own cost ceiling. For example, at $0.00015 per profile and a $0.00005 start fee, a $3 cap fits **19,999 profiles**. The next profile would bring the charge to $3.00005. For 25,000 followers at those prices, the estimated minimum ceiling is $3.76. The check uses the live Free rates before collection.

The script flags a **sample** if the saved count falls below the expected count, reaches your chosen limit or comes close to the estimated spending ceiling. Check **Console → Runs** for the input limits, charges and log. A count alone cannot tell you why collection ended. Recovering an existing run downloads only the rows already collected. Add `--expected-followers` to check them against the displayed count. Starting another run can charge for the same profiles again.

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

Under **Run options**, set [Maximum cost per run](https://docs.apify.com/actors/monetize/pay-per-event) before starting. Leave room in your budget for both the test and the full run. Each run has its own cap. If you only want to use existing credits, keep the combined limits within your remaining balance.

### Test ten rows

In **Input**, switch to **JSON**, replace the entire example with this [Actor input](https://apify.com/arjun_code/x-twitter-followers-followings-scraper/input-schema) and change `YOUR_HANDLE` to your username without `@`.

```json
{
  "screenNames": ["YOUR_HANDLE"],
  "relationshipType": "followers",
  "maxItemsPerUser": 10,
  "includeRawUser": false
}
```

Select **Start**. In **Output**, check that `source_screen_name` is your handle, `relationship_type` is `followers` and `screen_name` identifies a follower. The bio is in `description` and can be blank.

### Collect and download

- Change `maxItemsPerUser` to the number of profiles you want. Use `0` to request every available page. For a full export also set `"maxProfilesScannedPerUser": 0` to avoid stopping at a filter scan limit. Recheck the price, target count and dollar ceiling before starting.
- To exclude protected follower profiles, add `"visibility": "public"` to the input. The 20,000-profile scan default applies only when filters are active.
- Start the run. Check its status, log and row count. X can return fewer profiles than your displayed count. A timeout or spending cap can also leave you with a partial snapshot.
- Open the full run’s [dataset](https://docs.apify.com/storage/dataset). Select **Export → JSON → Download**. CSV with headers also works. Keep the export in the ignored `private/` folder or outside the repository and avoid resaving it in a spreadsheet, which can round long IDs.

To minimize the export, use **Select fields** to keep only `status`, `source_screen_name`, `relationship_type`, `user_id`, `screen_name`, `name`, `description` and `protected`.

## 4. Open your wrap

Unzip the [project](../README.md), open `index.html` in your browser and choose the downloaded file. Compare the imported count with the dataset. If you used a limit, describe the result as a sample. Review the graphic and text before sharing.

Keep [Apify storage access](https://docs.apify.com/account/collaboration/general-resource-access) restricted. Keep the raw files and run links private. Delete unneeded copies from Apify and your computer when you finish.
