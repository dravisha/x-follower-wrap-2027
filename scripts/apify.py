"""Free-plan Apify exporter for a single public X account. Requires Python 3.10+."""

import argparse
import json
import os
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from decimal import Decimal, ROUND_CEILING
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

if __name__ == "__main__":
    from profile_input import profile_handle
else:
    from scripts.profile_input import profile_handle

ACTOR = "3bgHezKiaAzJ9fidR"  # arjun_code/x-twitter-followers-followings-scraper
BASE = "https://api.apify.com/v2"
FIELDS = "status,source_screen_name,relationship_type,user_id,screen_name,name,description,protected"
PAGE = 1000
CREDIT_OPTIONS = (
    "Wait for renewal or request a smaller sample if credits remain. To buy more usage, "
    "upgrade manually at https://apify.com/pricing, export through Console and import locally. "
    "This script only runs on Free."
)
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
        raise Error("No local APIFY_TOKEN. Open https://console.apify.com/ to check Free billing and "
                    "pricing or continue in Console. Never send a token in chat. See docs/APIFY.md.")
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


def free_rates(pricing):
    """Minimum startup fee and per-profile price. Never substitute a paid tier."""
    def price(event):
        if "eventTieredPricingUsd" in event:
            return Decimal(str(event["eventTieredPricingUsd"]["FREE"]["tieredEventPriceUsd"]))
        return Decimal(str(event["eventPriceUsd"]))

    try:
        events = pricing["pricingPerEvent"]["actorChargeEvents"]
        start = price(events["apify-actor-start"])
        unit = price(events["relationship-result"])
        if start.is_finite() and unit.is_finite() and start >= 0 and unit > 0:
            return start, unit
    except (KeyError, TypeError, ValueError, ArithmeticError):
        pass
    return None


def estimated_capacity(maximum, pricing):
    """Best-case row count after one minimum startup fee."""
    rates = free_rates(pricing)
    if rates is None:
        return None
    start, unit = rates
    return max(0, int((maximum - start) // unit))


def minimum_cap(target, pricing):
    start, unit = free_rates(pricing)
    minimum = Decimal(str(pricing.get("minimalMaxTotalChargeUsd") or 0))
    return max(minimum, start + target * unit).quantize(Decimal("0.01"), rounding=ROUND_CEILING)


def active_pricing():
    actor = request(f"/actors/{ACTOR}")
    now = datetime.now(timezone.utc)
    history = [(datetime.fromisoformat(p["startedAt"].replace("Z", "+00:00")), p)
               for p in actor["pricingInfos"]]
    prices = max((p for p in history if p[0] <= now), key=lambda p: p[0], default=None)
    if not prices or prices[1]["pricingModel"] != "PAY_PER_EVENT" or prices[1].get("isPPEPlatformUsagePaidByUser"):
        raise Error("Actor pricing changed or could not be verified. No run started.")
    return prices[1]


def preview_credit(expected, *, as_json=False):
    credit = available_credit()
    if not as_json:
        print(f"Apify Free balance estimate: USD {credit:.2f}. No run started.")
    pricing = active_pricing()
    capacity = estimated_capacity(credit, pricing)
    if capacity is None:
        raise Error("Could not verify the Actor's Free prices. Check its pricing in Console.")
    start, unit = free_rates(pricing)
    if credit < Decimal(str(pricing.get("minimalMaxTotalChargeUsd") or 0)):
        capacity = 0
    amount = minimum_cap(expected, pricing) if expected else None
    if as_json:
        # Allowlist only cost inputs and estimates. No account details, run IDs
        # or raw API responses. Decimal strings preserve the checked ceiling.
        print(json.dumps({
            "creditUsd": f"{credit:.2f}",
            "minimumStartupUsd": f"{start:f}",
            "profileUsd": f"{unit:f}",
            "capacity": capacity,
            "expectedFollowers": expected,
            "minimumCapUsd": f"{amount:.2f}" if amount is not None else None,
            "fits": amount <= credit if amount is not None else None,
        }))
        return
    print(f"USD {unit:f} per profile and a minimum USD {start:f} startup charge. "
          f"Remaining balance covers up to {capacity:,} profiles. Actual results may be lower.")
    if amount is not None:
        print(f"Estimated minimum cap for {expected:,} profiles: USD {amount:.2f}. "
              "Leave room for higher startup fees.")
        if amount > credit:
            print("This exceeds your free balance.", CREDIT_OPTIONS)
    elif not capacity:
        print(CREDIT_OPTIONS)
    print(STORAGE_REMINDER)


def check_budget(maximum, credit, target, allow_partial):
    if credit is None or (maximum is not None and maximum > credit):
        raise Error("Supply --credit-usd from --check-credit or Billing. The cap must fit within your free balance.")
    available = available_credit()
    if maximum is None:
        maximum = min(available, credit, Decimal("5.00"))
    if maximum <= 0 or maximum > available:
        raise Error("The cap exceeds available free credits. " + CREDIT_OPTIONS)
    pricing = active_pricing()
    if maximum < Decimal(str(pricing.get("minimalMaxTotalChargeUsd") or 0)):
        raise Error("Your cap is below the Actor minimum. No run started. " + CREDIT_OPTIONS)
    capacity = estimated_capacity(maximum, pricing)
    if capacity == 0:
        raise Error("Your cap cannot cover a single profile. No run started. " + CREDIT_OPTIONS)
    if capacity is None:
        warning = "Could not verify the startup fee or per-profile Free price."
    elif target and capacity < target:
        warning = (f"A USD {maximum:.2f} cap covers up to {capacity:,} profiles. "
                   f"For {target:,}, the estimated minimum cap is USD {minimum_cap(target, pricing):.2f}.")
    else:
        warning = ""
    if warning:
        if not allow_partial:
            advice = CREDIT_OPTIONS if capacity and minimum_cap(target, pricing) > available else ""
            raise Error(f"{warning} No run started. Check pricing and credits or explicitly "
                        f"choose a sample with --allow-partial. {advice}".strip())
        print(warning, "Proceeding with a sample as requested.")
    elif capacity is not None and (not target or target >= capacity):
        print(f"At current Free prices, this cap covers up to {capacity:,} profiles "
              "after the minimum start fee. Actual results may be lower.")
    return maximum, capacity


def displayed_count(value):
    """Parse the public counter. Never use a rounded number as a collection limit."""
    if not value:
        return None
    if re.fullmatch(r"(?:[0-9]{1,12}|[0-9]{1,3}(?:,[0-9]{3}){1,3})", value):
        return int(value.replace(",", ""))
    match = re.fullmatch(r"([0-9]{1,6}(?:[.][0-9]{1,3})?)([KkMm])", value)
    if not match:
        raise Error("Use a positive --expected-followers count such as 11500, 11,500 or 11.5K.")
    return int(Decimal(match[1]) * (1000 if match[2].lower() == "k" else 1_000_000))


def coverage_notice(count, limit, capacity, expected, allow_partial):
    reasons = []
    # A successful, unlimited export can differ from a rounded, moving
    # profile counter. A small discrepancy alone proves neither outcome.
    if expected and count < expected:
        if expected - count <= max(1, expected // 100):
            print(f"Downloaded {count:,} profiles. X displayed about {expected:,}. "
                  "The difference may reflect rounding or changes in follower count. "
                  "Check the run log for completeness.")
        else:
            reasons.append(f"Downloaded {count:,} of {expected:,} expected followers.")
    if limit and count >= limit:
        reasons.append("The export reached the requested profile limit.")
    elif limit and count < limit and not expected:
        reasons.append("The export returned fewer profiles than requested.")
    # The actual startup charge can vary with Actor memory. Allow 0.1% headroom.
    if capacity and count >= capacity - max(1, capacity // 1000):
        reasons.append("The row count matches the estimated spending cap." if count == capacity
                       else "The row count is close to the estimated spending cap.")
    if allow_partial and (capacity is None or not expected):
        reasons.append("Full coverage could not be verified.")
    if expected and count >= expected and not limit and reasons:
        print(*reasons, "The expected count was reached. Check the run log for any truncation.")
        return
    if reasons:
        print(*reasons, "Treat this export as a sample. Check the existing run's log and charges "
              "in Apify Console before considering another run.")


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
    parser.add_argument("--expected-followers", help="Follower count on X, e.g. 11500 or 11.5K")
    parser.add_argument("--allow-partial", action="store_true",
                        help="Accept a sample if coverage is unknown or the cap may fall short")
    parser.add_argument("--max-usd", type=cost,
                        help="Run ceiling. For --limit 0 only, defaults to remaining free credit up to USD 5")
    parser.add_argument("--credit-usd", type=cost, help="Remaining free credits from --check-credit or Billing")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--check-credit", action="store_true",
                        help="Read Free balance and Actor pricing. Never starts a run.")
    parser.add_argument("--json", action="store_true",
                        help="With --check-credit, print only cost and capacity estimates as JSON.")
    parser.add_argument("--prompt-token", action="store_true", help="Enter a hidden token in your own terminal")
    parser.add_argument("--run-id", help="Download an existing run without starting a new one")
    parser.add_argument("--confirm", action="store_true", help="Allow network requests")
    args = parser.parse_args(argv)
    if args.json and not args.check_credit:
        raise Error("Use --json only with --check-credit.")
    expected = displayed_count(args.expected_followers)
    if expected is not None and expected <= 0:
        raise Error("Use a positive --expected-followers count.")
    if args.prompt_token and (args.check_credit or args.confirm):
        if not sys.stdin.isatty():
            raise Error("Use --prompt-token only in your own interactive terminal.")
        from getpass import getpass
        os.environ["APIFY_TOKEN"] = getpass("Apify token (hidden): ").strip()
    if args.check_credit:
        if args.confirm or args.allow_partial or any(value is not None for value in
                (args.handle, args.output, args.run_id, args.limit, args.credit_usd, args.max_usd)):
            raise Error("Use --check-credit with only --expected-followers, --json or --prompt-token.")
        preview_credit(expected, as_json=args.json)
        return
    if not args.output:
        raise Error("Choose a new --output path ending in .json.")
    limit = capacity = None  # A recovered run may have different prices or limits.
    if args.run_id is not None:
        identifier(args.run_id)
        if args.allow_partial or any(x is not None for x in (args.handle, args.limit, args.max_usd, args.credit_usd)):
            raise Error("Use --run-id with --output, --confirm and optionally --expected-followers.")
        summary = "Download an existing run only."
    else:
        args.handle = profile_handle(args.handle)
        if not args.handle:
            raise Error("Supply a valid X handle or profile link.")
        limit = 100 if args.limit is None else args.limit
        if limit < 0:
            raise Error("Use a nonnegative --limit.")
        if limit and args.max_usd is None:
            raise Error("Supply --max-usd for a fixed profile limit.")
        if not limit and not expected and not args.allow_partial:
            raise Error("For --limit 0, provide --expected-followers from X, or explicitly accept "
                        "a sample with --allow-partial if the follower count is unknown.")
        cap = (f"USD {args.max_usd:.2f} cap" if args.max_usd is not None else
               f"verified remaining Free balance, up to USD {args.credit_usd or Decimal('5'):.2f} "
               "and never above --credit-usd")
        summary = f"@{args.handle}, {limit or 'all available'} followers, {cap}."
    path = args.output
    if path.suffix.lower() != ".json" or os.path.lexists(path):
        raise Error("Choose a new .json output path. Existing files are never replaced.")
    if not args.confirm:
        print("Dry run. No requests or files created.", summary)
        if not args.run_id:
            print(STORAGE_REMINDER)
        return

    if not args.run_id:
        maximum, capacity = check_budget(args.max_usd, args.credit_usd, limit or expected, args.allow_partial)
    path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        temp = Path(folder) / "export"
        with temp.open("x", encoding="utf-8") as out:
            temp.chmod(0o600)
            if not args.run_id:
                body = {"screenNames": [args.handle], "relationshipType": "followers",
                        "maxItemsPerUser": limit, "includeRawUser": False}
                if not limit:
                    body["maxProfilesScannedPerUser"] = 0
                print(f"Starting once for @{args.handle}, {limit or 'all available'} followers, "
                      f"USD {maximum:.2f} cap. If interrupted, use the run ID from Console.")
                run = request(f"/actors/{ACTOR}/runs", {"maxTotalChargeUsd": str(maximum)}, body)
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
    coverage_notice(count, limit, capacity, expected, args.allow_partial)


if __name__ == "__main__":
    try:
        main()
    except (Error, OSError, HTTPException, KeyError, TypeError, ValueError, AttributeError, ArithmeticError, KeyboardInterrupt) as exc:
        print(str(exc) if isinstance(exc, Error) else "Stopped. Check your output path and Apify Console.", file=sys.stderr)
        if "--check-credit" not in sys.argv[1:]:
            print("Check existing runs before retrying. A started run may continue and consume credits.", file=sys.stderr)
        sys.exit(1)
