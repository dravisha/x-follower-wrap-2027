# Get your followers through X without Apify

Use this route for your own public account if you have X developer access. The script uses Python 3.10+ and its standard library. Already have a list of names and bios? Open `index.html` and import your file directly to skip API charges.

You can supply a username or a direct X or Twitter profile link. Quote the link in a shell command. The script reads the username locally and rejects status or search links.

## 1. Preview the run

Run from the repo folder. Replace `YOUR_HANDLE` with your X username. This preview makes **zero requests** and needs no credentials.

```sh
python3 scripts/x-api.py YOUR_HANDLE --limit 100 --output private/followers.json
```

## 2. Check pricing and set up access

Open the [X Developer Console](https://console.x.com/) and create or select your app. Check [X pricing](https://docs.x.com/x-api/getting-started/pricing) for both the username lookup and follower reads. Set a spending limit you’re comfortable with and check auto-recharge settings. X can charge per returned resource. A 100-row limit caps the follower count, **not the price**. Budget at the standard rate unless X confirms a discount applies to your authentication method.

Get the app’s [Bearer Token](https://docs.x.com/x-api/users/follows/quickstart). Store it in the local environment as `X_BEARER_TOKEN`. For macOS or Linux with Bash or Zsh, use this hidden prompt in your own terminal. Keep secrets out of chat, the repo and shell history.

```sh
export X_BEARER_TOKEN="$(python3 -c 'import getpass; print(getpass.getpass("X bearer token: "))')"
```

## 3. Fetch only after approving the cost

Run this in the same terminal. Adding `--confirm` authorizes billable requests. Finish by removing the token from the shell.

```sh
python3 scripts/x-api.py YOUR_HANDLE --limit 100 --output private/followers.json --confirm
unset X_BEARER_TOKEN
```

Open `index.html` and load `private/followers.json`. Keep that file private. Review the graphic and caption before sharing them.

## Coverage and retries

The script [resolves the username](https://docs.x.com/x-api/users/get-user-by-username) and [pages through followers](https://docs.x.com/x-api/users/get-followers) in batches of up to 1,000. It stops at the requested row count, the end of available results, or an error. The count can differ from X’s display. Bios may be empty, and a capped sample reflects only the accounts X returned.

For a larger run, preview again with your desired limit (up to 100,000), a new output filename and a fresh cost check. A second run starts at the beginning. It can incur additional charges. There are no automatic retries or file overwrites. On a failed page, the script saves earlier rows to the chosen file if available, reports a partial export and exits with a nonzero status. Check access for 401/403, credits for 402 and rate limits for 429.
