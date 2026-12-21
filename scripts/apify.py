"""Free-plan Apify exporter for a single public X account. Requires Python 3.10+."""

import argparse
import json
import os
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from decimal import Decimal
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

ACTOR = "3bgHezKiaAzJ9fidR"  # arjun_code/x-twitter-followers-followings-scraper
BASE = "https://api.apify.com/v2"
FIELDS = "status,source_screen_name,relationship_type,user_id,screen_name,name,description,protected"
PAGE = 1000
STORAGE_REMINDER = (
    'Before starting, enable "Allow this token to access default run storages" on a limited token. '
    'Checking the balance does not verify dataset permissions. See docs/APIFY.md.'
)


class Error(Exception):
    """A message safe to display without any API response or credentials."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise Error("Unexpected redirect from Apify. Request stopped.")


def request(path, query=None, body=None, *, pagination=None):
    token = os.environ.get("APIFY_TOKEN", "").strip()
    if not token:
        raise Error("Set APIFY_TOKEN in your environment. Never pass a token on the command line.")
    url = BASE + path + ("?" + urlencode(query) if query else "")
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    payload = None if body is None else json.dumps(body).encode()
    try:
        req = Request(url, data=payload, headers=headers)
        with build_opener(NoRedirect).open(req, timeout=60) as response:
            if pagination is not None:
                for field in ("Offset", "Total"):
                    value = response.headers.get("X-Apify-Pagination-" + field)
                    if value is not None:
                        pagination[field] = int(value)
            result = json.load(response)
    except HTTPError as exc:
        exc.close()
        if exc.code in (401, 403, 404) and path.startswith(("/actor-runs/", "/datasets/")):
            raise Error(
                f'HTTP {exc.code} reading the run or dataset. Check the token and run ID. Do not start another run. '
                'In Apify token settings enable "Allow this token to access default run storages" '
                'and grant List runs if using a replacement token. Use --run-id with the existing run from '
                'Console → Runs, or export its dataset there. See docs/APIFY.md.'
            ) from None
        if exc.code == 403:
            raise Error("HTTP 403. Check token permissions for account usage and this Actor "
                        "in docs/APIFY.md. Check Console → Runs before trying again.") from None
        raise Error(f"Apify returned HTTP {exc.code}. Check the Console and token permissions.") from None
    except (OSError, HTTPException, ValueError):
        raise Error("Apify request failed. Check your connection and the Console.") from None
    return result if isinstance(result, list) else result["data"]


def cost(value):
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]{1,2})?", value) or not 0 < Decimal(value) <= 5:
        raise argparse.ArgumentTypeError("enter a USD amount from 0.01 to 5.00")
    return Decimal(value)


def available_credit():
    account = request("/users/me")
    plan = account["plan"]
    tier = plan.get("tier") or plan.get("id", "")
    if tier.lower() != "free" or plan["monthlyBasePriceUsd"] != 0 or account.get("isPaying"):
        raise Error("Only Apify Free accounts are supported.")
    usage = request("/users/me/limits")
    allowance = min(Decimal(str(plan["monthlyUsageCreditsUsd"])),
                    Decimal(str(usage["limits"]["maxMonthlyUsageUsd"])), Decimal("5"))
    used = Decimal(str(usage["current"]["monthlyUsageUsd"]))
    if not used.is_finite() or used < 0 or not allowance.is_finite():
        raise Error("Could not verify remaining credit.")
    return max(Decimal("0"), allowance - used).quantize(Decimal(".01"), rounding="ROUND_DOWN")


def check_budget(maximum, credit):
    if credit is None or maximum > credit:
        raise Error("Supply --credit-usd from Billing. The cap must fit within your free balance.")
    if maximum > available_credit():
        raise Error("The cap exceeds available free credits. Reduce it or wait for renewal.")
    actor = request(f"/actors/{ACTOR}")
    now = datetime.now(timezone.utc)
    history = [(datetime.fromisoformat(p["startedAt"].replace("Z", "+00:00")), p)
               for p in actor["pricingInfos"]]
    prices = max((p for p in history if p[0] <= now), key=lambda p: p[0], default=None)
    if not prices or prices[1]["pricingModel"] != "PAY_PER_EVENT" or prices[1].get("isPPEPlatformUsagePaidByUser"):
        raise Error("Actor pricing changed or could not be verified. No run started.")
    if maximum < Decimal(str(prices[1].get("minimalMaxTotalChargeUsd") or 0)):
        raise Error("Your cap is below the Actor minimum. No run started.")


def identifier(value):
    if not re.fullmatch(r"[a-zA-Z0-9]{1,64}", value):
        raise Error("Invalid Apify ID.")
    return value


def fetch_dataset(run_id):
    while True:
        run = request("/actor-runs/" + identifier(run_id), {"waitForFinish": 30})
        if run["actId"] != ACTOR:
            raise Error("This run belongs to a different Actor.")
        if run["status"] == "SUCCEEDED":
            return identifier(run["defaultDatasetId"])
        if run["status"] not in ("READY", "RUNNING"):
            raise Error("The run did not succeed. Check its log and any partial results in Console.")
        time.sleep(2)


def download(dataset, out, handle):
    expected = None
    seen_pages = set()
    offset = 0
    out.write("[")
    # A server can return fewer rows than requested even when more pages exist.
    # Use the items endpoint's total. Separate dataset metadata can lag new writes.
    while True:
        query = {"format": "json", "offset": offset, "limit": PAGE, "fields": FIELDS}
        pagination = {}
        rows = request(f"/datasets/{dataset}/items", query, pagination=pagination)
        if not isinstance(rows, list):
            raise Error("Unexpected dataset response.")
        if expected is None:
            expected = pagination.get("Total")
            if expected is None or expected < 0:
                raise Error("Missing dataset total. Verify the export in Console or retry with --run-id.")
        if pagination.get("Offset", offset) != offset or pagination.get("Total", expected) != expected:
            raise Error("Dataset pagination changed. Use --run-id to retry the download.")
        if not rows:
            break
        if len(rows) > PAGE or not all(isinstance(row, dict) for row in rows):
            raise Error("Unexpected dataset page. Inspect the existing run in Console.")
        if offset + len(rows) > expected:
            raise Error("Dataset exceeds its reported size. Use --run-id to retry the download.")
        page = tuple(str(row.get("user_id") or row.get("screen_name") or "") for row in rows)
        if not all(page) or page in seen_pages:
            raise Error("Missing profile IDs or repeated page. Use --run-id to retry the download.")
        seen_pages.add(page)
        for row in rows:
            source = row.get("source_screen_name", "").lower()
            if (row.get("status") != "success" or row.get("relationship_type") != "followers"
                    or not source or (handle and handle.lower() != source)):
                raise Error("Incomplete results or different source. Review the dataset in Apify.")
            handle = source
            if offset:
                out.write(",")
            json.dump({k: row[k] for k in FIELDS.split(",") if k in row}, out, ensure_ascii=False)
            offset += 1
    if offset != expected:
        raise Error(f"Incomplete download ({offset:,} of {expected:,} rows). "
                    "Use --run-id to retry the download without starting a new run.")
    if not offset:
        raise Error("No profiles returned. Inspect this run before trying again.")
    out.write("]\n")
    return offset


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("handle", nargs="?")
    parser.add_argument("--limit", type=int, help="Profiles to request (default 100, 0 = all)")
    parser.add_argument("--max-usd", type=cost, help="Maximum cost of a new run")
    parser.add_argument("--credit-usd", type=cost, help="Remaining free credits shown in Billing")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--check-credit", action="store_true", help="Read plan and balance only. Never starts a run.")
    parser.add_argument("--prompt-token", action="store_true", help="Enter a hidden token in your own terminal")
    parser.add_argument("--run-id", help="Download an existing run without starting a new one")
    parser.add_argument("--confirm", action="store_true", help="Allow network requests")
    args = parser.parse_args(argv)
    if args.prompt_token and (args.check_credit or args.confirm):
        if not sys.stdin.isatty():
            raise Error("Use --prompt-token only in your own interactive terminal.")
        from getpass import getpass
        os.environ["APIFY_TOKEN"] = getpass("Apify token (hidden): ").strip()
    if args.check_credit:
        if args.confirm or args.handle or args.output or args.run_id:
            raise Error("Use --check-credit by itself.")
        print(f"Apify Free balance estimate: USD {available_credit():.2f}. No run started.")
        print(STORAGE_REMINDER)
        return
    if not args.output:
        raise Error("Choose a new --output path ending in .json.")
    if args.run_id is not None:
        identifier(args.run_id)
        if any(x is not None for x in (args.handle, args.limit, args.max_usd, args.credit_usd)):
            raise Error("Use --run-id with only --output and --confirm.")
        summary = "Download an existing run only."
    else:
        if not re.fullmatch(r"@?[A-Za-z0-9_]{1,15}", args.handle or "") or args.max_usd is None:
            raise Error("Supply a valid X handle and --max-usd.")
        args.handle = args.handle.lstrip("@")
        limit = 100 if args.limit is None else args.limit
        if limit < 0:
            raise Error("Use a nonnegative --limit.")
        summary = f"@{args.handle}, {limit or 'all available'} followers, USD {args.max_usd:.2f} cap."
    path = args.output
    if path.suffix.lower() != ".json" or os.path.lexists(path):
        raise Error("Choose a new .json output path. Existing files are never replaced.")
    if not args.confirm:
        print("Dry run. No requests or files created.", summary)
        if not args.run_id:
            print(STORAGE_REMINDER)
        return

    path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        temp = Path(folder) / "export"
        with temp.open("x", encoding="utf-8") as out:
            temp.chmod(0o600)
            if not args.run_id:
                check_budget(args.max_usd, args.credit_usd)
                body = {"screenNames": [args.handle], "relationshipType": "followers",
                        "maxItemsPerUser": limit, "includeRawUser": False}
                print("Starting once.", summary, "If interrupted, use the run ID from Console.")
                run = request(f"/actors/{ACTOR}/runs", {"maxTotalChargeUsd": str(args.max_usd)}, body)
                args.run_id = run["id"]
            try:
                count = download(fetch_dataset(args.run_id), out, args.handle)
            except Error as exc:
                if "--run-id" in str(exc):
                    raise
                raise Error(f"{exc} Check Console → Runs. For a completed run, retry the download "
                            "with --run-id to avoid another charge.") from None
        os.link(temp, path)  # Publish a complete file only if the destination is still free.
    print(f"Saved {count:,} follower rows. Open index.html and select your JSON file.")


if __name__ == "__main__":
    try:
        main()
    except (Error, OSError, HTTPException, KeyError, TypeError, ValueError, AttributeError, ArithmeticError, KeyboardInterrupt) as exc:
        print(str(exc) if isinstance(exc, Error) else "Stopped. Check your output path and Apify Console.", file=sys.stderr)
        print("Check existing runs before retrying. A started run may continue and consume credits.", file=sys.stderr)
        sys.exit(1)
