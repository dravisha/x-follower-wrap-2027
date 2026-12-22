#!/usr/bin/env python3
"""Export a bounded sample of your public X followers. No requests without --confirm."""

import argparse
import http.client
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlencode


if __name__ == "__main__":
    from profile_input import profile_handle
else:
    from scripts.profile_input import profile_handle


class ExportError(Exception):
    """A safe, user-facing error. Never include raw X responses or headers."""


def request(token, path, params):
    # A fixed HTTPS origin, no redirects, and no retries of billable requests.
    conn = http.client.HTTPSConnection("api.x.com", timeout=30)
    try:
        conn.request("GET", f"/2/users/{path}?{urlencode(params)}",
                     headers={"Authorization": f"Bearer {token}"})
        response = conn.getresponse()
        if response.status != 200:
            hint = {
                401: "Check X_BEARER_TOKEN.",
                402: "Check credits and spending limits.",
                403: "Check app access and profile visibility.",
                404: "Check your X handle.",
                429: "Rate limited. Check usage and wait before trying again.",
            }.get(response.status, "Check app access and usage in the X console.")
            raise ExportError(f"X returned HTTP {response.status}. {hint}")
        payload = json.loads(response.read())
    except (OSError, http.client.HTTPException, ValueError) as exc:
        raise ExportError("Could not read the X response. Check usage before retrying.") from exc
    finally:
        conn.close()
    if not isinstance(payload, dict):
        raise ExportError("Unexpected X response.")
    return payload


def account_id(user):
    if not isinstance(user, dict) or not re.fullmatch(r"[0-9]{1,22}", str(user.get("id"))):
        raise ExportError("X returned a profile without a valid account ID.")
    return str(user["id"])


def collect(handle, token, limit, page_cap, rows):
    """Append as pages arrive so earlier results survive a later error."""
    lookup = request(token, f"by/username/{handle}", {"user.fields": "protected"})
    target = lookup.get("data")
    if lookup.get("errors") or not target:
        raise ExportError("Could not look up this account. Check your public X handle.")
    target_id = account_id(target)
    if target.get("protected") or str(target.get("username")).lower() != handle.lower():
        raise ExportError("Expected a matching public X account.")

    params = {"user.fields": "description,protected"}
    seen_tokens = set()
    remaining = limit
    for _ in range(page_cap):
        count = min(1000, remaining)
        params["max_results"] = count
        page = request(token, f"{target_id}/followers", params)
        data, meta = page.get("data", []), page.get("meta")
        if not isinstance(data, list) or len(data) > count or not isinstance(meta, dict):
            raise ExportError("Unexpected X follower page.")
        for user in data:
            rows.append({
                "source_screen_name": handle,
                "relationship_type": "followers",
                "user_id": account_id(user),
                "screen_name": user.get("username", ""),
                "name": user.get("name", ""),
                "description": user.get("description") or "",
                "protected": bool(user.get("protected")),
            })
        if page.get("errors") or meta.get("result_count", len(data)) != len(data):
            raise ExportError("X reported missing records. Treat this as a partial sample.")
        cursor = meta.get("next_token")
        remaining -= len(data)
        if not cursor:
            return "Reached the end of X’s available results."
        if not remaining:
            return "Reached the requested limit. More followers may be available."
        if not isinstance(cursor, str) or cursor in seen_tokens:
            raise ExportError("X returned an invalid or repeated page cursor.")
        seen_tokens.add(cursor)
        params["pagination_token"] = cursor
    raise ExportError("Reached the page safety limit before the end of the list.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("handle", help="your public X username or profile link")
    parser.add_argument("--limit", type=int, default=100, help="maximum rows, default 100")
    parser.add_argument("--output", type=Path, default=Path("private/followers.json"))
    parser.add_argument("--confirm", action="store_true", help="allow billable X API reads")
    args = parser.parse_args(argv)
    handle = profile_handle(args.handle)
    if not handle:
        parser.error("Expected an X username or profile link.")
    if not 1 <= args.limit <= 100_000:
        parser.error("--limit must be between 1 and 100000.")
    if args.output.suffix.lower() != ".json":
        parser.error("--output must be a new .json file.")

    page_cap = (args.limit + 999) // 1000 + 5
    print(f"One username lookup and up to {page_cap} follower requests, "
          f"at most {args.limit:,} follower rows. X may charge per resource.")
    if not args.confirm:
        print("Dry run only. Check X prices and spending limits before adding --confirm.")
        return 0
    token = os.environ.get("X_BEARER_TOKEN", "").strip()
    if not token:
        print("Set X_BEARER_TOKEN in your local environment. See docs/X-API.md.", file=sys.stderr)
        return 1

    rows = []
    try:
        # Reserve the destination before spending, without overwriting an earlier run.
        args.output.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd = os.open(args.output, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as out:
            try:
                reason = collect(handle, token, args.limit, page_cap, rows)
            except (ExportError, KeyboardInterrupt) as error:
                print(str(error) or "Interrupted.", file=sys.stderr)
                reason = None
            if rows:
                json.dump(rows, out, ensure_ascii=False)
        if not rows:
            args.output.unlink()
            print("No rows saved.", file=sys.stderr)
            return 1
    except FileExistsError:
        print("Destination already exists. Choose a new path.", file=sys.stderr)
        return 1
    except OSError:
        print("Could not write the export. Check permissions and disk space.", file=sys.stderr)
        return 1
    if not reason:
        print(f"Partial export saved ({len(rows):,} rows). Check costs before repeating.", file=sys.stderr)
        return 1
    print(f"Saved {len(rows):,} rows. {reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
