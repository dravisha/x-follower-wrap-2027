# Get your X followers from Apify

Already have a follower export? Skip to [opening your wrap](#4-open-your-wrap).

Use **one public X account you own**. Apify and a third-party scraper process the handle and follower profiles online. The wrap runs locally after download. Neither method needs X credentials or cookies. The API method requires an Apify token. The Console alternative uses your Apify sign-in.

## 1. Check your free credits

Use the [Apify Free plan](https://apify.com/pricing), currently $5 in usage credits per month. Open **Billing** in Apify Console, verify the plan is Free, and subtract this cycle’s usage from the included credits. Round down to cents and leave room for any work in progress. Recheck before each run. If the balance is low, reduce the sample or wait for renewal.

Open [Export X (Twitter) Followers & Following](https://apify.com/arjun_code/x-twitter-followers-followings-scraper) by `arjun_code` in Apify Console. Check your remaining credit and the [current price for your plan](https://apify.com/arjun_code/x-twitter-followers-followings-scraper/pricing).

For example, at $0.15 per 1,000 profiles, 14,000 results cost about $2.10 plus the start fee. A free account can still use up credits.

## 2. Use the API

With Python 3.10+ installed, open a terminal in the unzipped project. Replace `YOUR_HANDLE` with your handle. This preview makes **no network requests** and creates no files.

```sh
python3 scripts/apify.py YOUR_HANDLE --limit 100 --max-usd 1 --output private/followers.json
```

In Apify Console → **Settings → API & Integrations**, create a [limited token](https://docs.apify.com/account/api-tokens/limited-permissions). Check these settings **before starting the scraper**.

1. Grant read access to your plan and usage.
2. Under resource-specific permissions, select `arjun_code/x-twitter-followers-followings-scraper`. Allow reading and running this Actor. Add **List runs** if you need to recover a run started with a different token.
3. Turn on [**Allow this token to access default run storages**](https://docs.apify.com/account/api-tokens/limited-permissions#default-run-storages). This is off by default. With restricted storage, a run can spend credits and finish successfully while the token still cannot download the results. The balance check only verifies plan and usage access.

Keep the token out of the project, command history and screenshots. Set it as `APIFY_TOKEN` in your terminal session. This example for Bash or Zsh prompts without displaying the token.

```sh
printf 'Apify token (hidden): '
read -rs APIFY_TOKEN
export APIFY_TOKEN
printf '\n'
```

If the token is available to your coding agent, it can check the current [plan and usage](https://docs.apify.com/api/v2/users-me-limits-get) without starting the scraper.

```sh
python3 scripts/apify.py --check-credit
```

If the agent cannot access your terminal environment, run the next command yourself with `--prompt-token` added. The script prompts in your own interactive terminal and hides the input. Never paste a token into chat.

**The next command starts a real run.** Replace `4.50` with your remaining free balance. The example caps this run at $1. To request all available followers, change `--limit 100` to `--limit 0` and choose a cap within your remaining balance before starting. Each run starts from the beginning.

```sh
python3 scripts/apify.py YOUR_HANDLE --limit 100 --max-usd 1 --credit-usd 4.50 --output private/followers.json --confirm
unset APIFY_TOKEN
```

The script checks your [Free plan](https://docs.apify.com/api/v2/users-me-get), [usage](https://docs.apify.com/api/v2/users-me-limits-get) and the Actor’s pricing before starting. It passes your dollar ceiling as [`maxTotalChargeUsd`](https://docs.apify.com/api/v2/actors-runs-post). It refuses paid plans and caps above $5 or either available balance. The check cannot reserve credit against concurrent runs. Open the saved JSON in [step 4](#4-open-your-wrap).

The downloader checks the number of rows against the [dataset items API’s pagination total](https://docs.apify.com/api/v2/dataset-items-get). It accepts short pages and stops without publishing a file if it detects repeated pages or an incomplete download. A complete download covers what the Actor collected. The account’s displayed follower count can still differ.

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

- Change `maxItemsPerUser` to the number of profiles you want. Use `0` to request every available page. Recheck your dollar cap before starting.
- To exclude protected follower profiles, add `"visibility": "public"` to the input. Filtered runs check up to 20,000 profiles by default. Set `"maxProfilesScannedPerUser": 0` to keep scanning until the result limit or end of the list.
- Start the run. Check its status, log and row count. X can return fewer profiles than your displayed count. A timeout or spending cap can also leave you with a partial snapshot.
- Open the full run’s [dataset](https://docs.apify.com/storage/dataset). Select **Export → JSON → Download**. CSV with headers also works. Keep the export in the ignored `private/` folder or outside the repository and avoid resaving it in a spreadsheet, which can round long IDs.

To minimize the export, use **Select fields** to keep only `status`, `source_screen_name`, `relationship_type`, `user_id`, `screen_name`, `name`, `description` and `protected`.

## 4. Open your wrap

Unzip the [project](../README.md), open `index.html` in your browser and choose the downloaded file. Compare the imported count with the dataset. If you used a limit, describe the result as a sample. Review the graphic and text before sharing.

Keep [Apify storage access](https://docs.apify.com/account/collaboration/general-resource-access) restricted. Keep the raw files and run links private. Delete unneeded copies from Apify and your computer when you finish.
