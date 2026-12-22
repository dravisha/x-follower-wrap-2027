"""Offline checks. No Apify account or credentials required."""

import io
import json
import os
import tempfile
import unittest
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from scripts import apify


class ExportTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name) / "private" / "demo.json"
        self.base = ["--output", str(self.out)]
        self.command = self.base + ["sample", "--limit", "0", "--expected-followers", "2", "--max-usd", "1"]
        self.confirm = self.command + ["--credit-usd", "2", "--confirm"]
        self.resume = self.base + ["--run-id", "demo", "--confirm"]
        self.run = dict(id="demo", actId=apify.ACTOR, status="SUCCEEDED", defaultDatasetId="data")
        self.row = dict(status="success", relationship_type="followers", source_screen_name="Sample",
                        user_id="9007199254740993", screen_name="invented", description="Hi", extra="omit")
        self.plan = dict(tier="FREE", monthlyBasePriceUsd=0, monthlyUsageCreditsUsd=5)
        self.usage = dict(limits=dict(maxMonthlyUsageUsd=5), current=dict(monthlyUsageUsd=1))
        self.actor = dict(pricingInfos=[
            dict(startedAt="2020-01-01T00:00:00Z", pricingModel="PAY_PER_EVENT",
                 pricingPerEvent={"actorChargeEvents": {
                     "apify-actor-start": {"eventPriceUsd": 0.00005},
                     "relationship-result": {"eventTieredPricingUsd": {
                         "FREE": {"tieredEventPriceUsd": 0.00015},
                         "SILVER": {"tieredEventPriceUsd": 0.00009},
                     }},
                 }}),
            dict(startedAt="2099-01-01T00:00:00Z", pricingModel="PAY_PER_RESULT")
        ])
        block = patch.object(apify, "build_opener", side_effect=AssertionError("Unexpected network"))
        block.start()
        self.addCleanup(block.stop)

    def responses(self, replies):
        """Mock the low-level transport, including pagination headers and errors."""
        def response(obj):
            if isinstance(obj, Exception):
                return obj
            if isinstance(obj, tuple):
                rows, total, offset = obj
                stream = io.BytesIO(json.dumps(rows).encode())
                stream.headers = {"X-Apify-Pagination-Offset": str(offset)}
                if total is not None:
                    stream.headers["X-Apify-Pagination-Total"] = str(total)
                return stream
            return io.BytesIO(json.dumps({"data": obj}).encode())

        opener = patch.object(apify, "build_opener")
        transport = opener.start().return_value.open
        self.addCleanup(opener.stop)
        env = patch.dict(os.environ, {"APIFY_TOKEN": "mock-only"})
        env.start()
        self.addCleanup(env.stop)
        transport.side_effect = [response(item) for item in replies]
        return transport

    def test_read_balance_and_free_pricing_only(self):
        out = io.StringIO()
        usage = dict(self.usage, current=dict(monthlyUsageUsd=1.009))
        api = self.responses([{"plan": self.plan}, usage, self.actor])
        with redirect_stdout(out):
            apify.main(["--check-credit", "--expected-followers", "25000"])
        self.assertIn("USD 3.99", out.getvalue())
        self.assertIn("up to 26,599 profiles", out.getvalue())
        self.assertIn("25,000 profiles: USD 3.76", out.getvalue())
        self.assertIn("No run started", out.getvalue())
        self.assertIn("default run storages", out.getvalue())
        self.assertEqual(api.call_count, 3)
        self.assertTrue(all(call.args[0].get_method() == "GET" for call in api.call_args_list))
        self.assertFalse(self.out.exists())

    def test_private_credit_json_is_read_only_and_can_feed_the_cap(self):
        account = {"plan": self.plan, "email": "private@example.invalid", "id": "never-print"}
        usage = dict(self.usage, current=dict(monthlyUsageUsd=1.009))
        api = self.responses([account, usage, self.actor])
        with redirect_stdout(io.StringIO()) as out:
            apify.main(["--check-credit", "--json", "--expected-followers", "25000"])
        result = json.loads(out.getvalue())
        self.assertEqual(result, {
            "creditUsd": "3.99", "profileUsd": "0.00015", "minimumStartupUsd": "0.00005",
            "capacity": 26599, "expectedFollowers": 25000, "minimumCapUsd": "3.76", "fits": True,
        })
        self.assertEqual(apify.cost(result["creditUsd"]), apify.Decimal("3.99"))
        self.assertEqual(api.call_count, 3)
        self.assertTrue(all(c.args[0].get_method() == "GET" for c in api.call_args_list))
        self.assertFalse(self.out.exists())

    def test_credit_json_distinguishes_short_balance_and_unknown_count(self):
        for args, fits in [([], None), (["--expected-followers", "25000"], False)]:
            usage = dict(self.usage, current={"monthlyUsageUsd": 2})
            api = self.responses([{"plan": self.plan}, usage, self.actor])
            with redirect_stdout(io.StringIO()) as out:
                apify.main(["--check-credit", "--json"] + args)
            result = json.loads(out.getvalue())
            self.assertIs(result["fits"], fits)
            self.assertEqual(result["capacity"], 19999)
            self.assertEqual(result["minimumCapUsd"], "3.76" if args else None)
            self.assertTrue(all(c.args[0].get_method() == "GET" for c in api.call_args_list))

    def test_credit_json_does_not_start_runs_or_prompt_for_a_missing_token(self):
        for args in [self.confirm + ["--json"], ["--check-credit", "--json", "--confirm"]]:
            with patch.object(apify, "request") as api, self.assertRaisesRegex(apify.Error, "--check-credit"):
                apify.main(args)
            api.assert_not_called()
        with patch.dict(os.environ, {"APIFY_TOKEN": ""}), patch("getpass.getpass") as prompt, \
                redirect_stdout(io.StringIO()) as out, self.assertRaisesRegex(apify.Error, "console.apify.com"):
            apify.main(["--check-credit", "--json"])
        self.assertEqual(out.getvalue(), "")
        prompt.assert_not_called()
        self.assertFalse(self.out.exists())

    def test_credit_json_never_returns_partial_or_paid_results(self):
        for answers in [
            [{"plan": dict(self.plan, tier="STARTER")}],
            [{"plan": self.plan}, self.usage, {"pricingInfos": []}],
            [{"plan": self.plan}, self.usage, HTTPError("https://example.invalid", 403, "secret", {}, None)],
        ]:
            api = self.responses(answers)
            with redirect_stdout(io.StringIO()) as out, self.assertRaises(apify.Error):
                apify.main(["--check-credit", "--json"])
            self.assertEqual(out.getvalue(), "")
            self.assertTrue(all(c.args[0].get_method() == "GET" for c in api.call_args_list))

    def test_low_credit_shows_manual_options_without_charging(self):
        for used in [2, 5]:
            usage = dict(self.usage, current=dict(monthlyUsageUsd=used))
            api = self.responses([{"plan": self.plan}, usage, self.actor])
            with redirect_stdout(io.StringIO()) as out:
                apify.main(["--check-credit", "--expected-followers", "25000"])
            self.assertIn("https://apify.com/pricing", out.getvalue())
            self.assertIn("upgrade manually", out.getvalue())
            self.assertTrue(all(call.args[0].get_method() == "GET" for call in api.call_args_list))

    def test_unlimited_requires_target_or_explicit_sample_and_confirmed_credit(self):
        args = self.base + ["sample", "--limit", "0"]
        with patch.object(apify, "request") as api:
            with self.assertRaisesRegex(apify.Error, "--expected-followers"):
                apify.main(args + ["--credit-usd", "5", "--confirm"])
            with self.assertRaisesRegex(apify.Error, "--credit-usd"):
                apify.main(args + ["--expected-followers", "25000", "--confirm"])
            with self.assertRaisesRegex(apify.Error, "positive"):
                apify.main(args + ["--expected-followers", "0"])
            with self.assertRaisesRegex(apify.Error, "--max-usd"):
                apify.main(self.base + ["sample", "--limit", "200"])
            with redirect_stdout(io.StringIO()) as out:
                apify.main(args + ["--expected-followers", "25000"])
            self.assertIn("verified remaining Free balance, up to USD 5.00", out.getvalue())
            api.assert_not_called()

    def test_short_cap_prevents_collection_unless_partial_explicit(self):
        args = self.base + ["sample", "--max-usd", "3", "--credit-usd", "4", "--confirm"]
        full = args + ["--limit", "0", "--expected-followers", "25000"]
        for command in (full, args + ["--limit", "25000"]):
            api = self.responses([{"plan": self.plan}, self.usage, self.actor])
            with self.assertRaisesRegex(apify.Error, r"19,999.*25,000.*3\.76.*--allow-partial"):
                apify.main(command)
            self.assertTrue(all(call.args[0].get_method() == "GET" for call in api.call_args_list))
            self.assertFalse(self.out.parent.exists())
        api = self.responses([{"plan": self.plan}, self.usage, self.actor, self.run, self.run,
                              ([self.row], 1, 0), ([], 1, 1)])
        with redirect_stdout(io.StringIO()) as out:
            apify.main(full + ["--allow-partial"])
        self.assertIn("Treat this export as a sample", out.getvalue())
        posts = [call.args[0] for call in api.call_args_list if call.args[0].get_method() == "POST"]
        self.assertEqual(len(posts), 1)
        self.assertEqual(parse_qs(urlsplit(posts[0].full_url).query), {"maxTotalChargeUsd": ["3"]})

    def test_full_run_uses_lower_of_declared_credit_and_checked_free_balance(self):
        for declared, used, cap in [("5", 0, "5.00"), ("5", 1, "4.00"), ("3.80", 1, "3.80")]:
            usage = dict(self.usage, current=dict(monthlyUsageUsd=used))
            api = self.responses([{"plan": self.plan}, usage, self.actor, self.run, self.run,
                                  ([self.row], 1, 0), ([], 1, 1)])
            with redirect_stdout(io.StringIO()) as out:
                apify.main(self.base + ["sample", "--limit", "0", "--expected-followers", "25000",
                                        "--credit-usd", declared, "--confirm"])
            posts = [call.args[0] for call in api.call_args_list if call.args[0].get_method() == "POST"]
            self.assertEqual(len(posts), 1)
            self.assertEqual(parse_qs(urlsplit(posts[0].full_url).query), {"maxTotalChargeUsd": [cap]})
            self.assertEqual(json.loads(posts[0].data)["maxProfilesScannedPerUser"], 0)
            self.assertEqual(json.loads(posts[0].data)["maxItemsPerUser"], 0)
            self.assertIn("1 of 25,000", out.getvalue())
            self.assertIn("Treat this export as a sample", out.getvalue())
            self.out.unlink()

    def test_missing_free_rate_blocks_full_and_limited_runs(self):
        del self.actor["pricingInfos"][0]["pricingPerEvent"]
        for args in (self.confirm, self.confirm + ["--limit", "200"]):
            api = self.responses([{"plan": self.plan}, self.usage, self.actor])
            with self.assertRaisesRegex(apify.Error, "Free price"):
                apify.main(args)
            self.assertTrue(all(call.args[0].get_method() == "GET" for call in api.call_args_list))

    def test_full_export_continues_beyond_20000_with_one_approved_run(self):
        total = 25_000
        pages = [
            ([dict(self.row, user_id=str(i), screen_name=f"demo_{i}")
              for i in range(offset, min(total, offset + apify.PAGE))], total, offset)
            for offset in range(0, total, apify.PAGE)
        ]
        api = self.responses([{"plan": self.plan}, self.usage, self.actor, self.run, self.run,
                              *pages, ([], total, total)])
        with redirect_stdout(io.StringIO()) as out:
            apify.main(self.base + ["sample", "--limit", "0", "--expected-followers", str(total),
                                    "--credit-usd", "4", "--confirm"])
        self.assertEqual(sum(c.args[0].get_method() == "POST" for c in api.call_args_list), 1)
        self.assertIn("Saved 25,000", out.getvalue())
        self.assertNotIn("as a sample", out.getvalue())
        self.assertEqual(len(json.loads(self.out.read_text())), total)

    def test_allow_partial_cannot_waive_billing_checks(self):
        args = self.base + ["sample", "--limit", "0", "--allow-partial", "--credit-usd", "5", "--confirm"]
        for replies in [
            [{"plan": dict(self.plan, tier="STARTER")}],
            [{"plan": self.plan}, dict(self.usage, current={"monthlyUsageUsd": 5})],
            [{"plan": self.plan}, self.usage, {"pricingInfos": []}],
        ]:
            api = self.responses(replies)
            with self.assertRaises(apify.Error):
                apify.main(args)
            self.assertTrue(all(c.args[0].get_method() == "GET" for c in api.call_args_list))
            self.assertFalse(self.out.exists())
        api = self.responses([{"plan": self.plan}, self.usage, self.actor, self.run, self.run,
                              ([self.row], 1, 0), ([], 1, 1)])
        with redirect_stdout(io.StringIO()) as out:
            apify.main(args)
        self.assertIn("Treat this export as a sample", out.getvalue())
        self.assertEqual(sum(c.args[0].get_method() == "POST" for c in api.call_args_list), 1)

    def test_displayed_follower_counter(self):
        for count in ("11,500", "11500", "11.5K", "11.50k"):
            self.assertEqual(apify.displayed_count(count), 11500)
        self.assertEqual(apify.displayed_count("1.2M"), 1200000)
        for invalid in ("1,2", "11.5", "abc", "1Kk", "2e3"):
            with self.assertRaises(apify.Error):
                apify.displayed_count(invalid)

    def test_rounded_count_cannot_override_actual_limits(self):
        for limit, capacity, limited in [(0, 33333, False), (0, 11488, True), (11488, 33333, True)]:
            with redirect_stdout(io.StringIO()) as out:
                apify.coverage_notice(11488, limit, capacity, 11500, False)
            self.assertIn("rounding", out.getvalue())
            self.assertEqual("as a sample" in out.getvalue(), limited)
            self.assertNotIn("export is complete", out.getvalue())

    def test_profile_urls_use_the_same_dry_run_and_reject_other_links(self):
        for value in ["https://x.com/Sample?s=20", "twitter.com/Sample/", "@Sample"]:
            with redirect_stdout(io.StringIO()) as out:
                apify.main(self.base + [value, "--max-usd", "1"])
            self.assertIn("@Sample,", out.getvalue())
            self.assertNotIn("s=20", out.getvalue())
        for value in ["x.com/home", "https://x.com/s/status/7", "x.com.example.org/name",
                      "https://name@x.com/other", "https://x.com/../someone"]:
            with self.assertRaisesRegex(apify.Error, "X handle"):
                apify.main(self.base + [value, "--max-usd", "1"])

    def test_close_to_cap_warns_even_if_expected_count_reached(self):
        with redirect_stdout(io.StringIO()) as out:
            apify.coverage_notice(19997, 0, 19999, 19997, False)
        self.assertIn("close to the estimated spending cap", out.getvalue())
        self.assertNotIn("as a sample", out.getvalue())
        self.assertIn("expected count was reached", out.getvalue())

    def test_dry_run_does_nothing(self):
        with patch.object(apify, "request") as api, redirect_stdout(io.StringIO()) as notice:
            apify.main(self.command)
            self.assertIn("default run storages", notice.getvalue())
            api.assert_not_called()
        self.assertFalse(self.out.parent.exists())

    def test_requires_manual_limit(self):
        with patch.object(apify, "request") as api:
            for extra in ([], ["--credit-usd", "0.99"]):
                with self.assertRaises(apify.Error):
                    apify.main(self.command + extra + ["--confirm"])
            api.assert_not_called()
        for amount in ("0", "nan", "-1", "5.01", "1e6", "infinity"):
            with self.assertRaises(SystemExit), redirect_stderr(io.StringIO()):
                apify.main(self.command + ["--max-usd", amount])

    def test_no_paid_fallback(self):
        for answers in [
            [{"plan": dict(self.plan, tier="STARTER")}],
            [{"plan": self.plan}, dict(self.usage, current=dict(monthlyUsageUsd=4.1))],
            [{"plan": self.plan}, self.usage, {"pricingInfos": []}],
            [{"plan": self.plan}, self.usage, {"pricingInfos": [
                dict(startedAt="2020-01-01T00:00:00Z", pricingModel="FREE")]}],
        ]:
            with patch.object(apify, "request", side_effect=answers), self.assertRaises(apify.Error):
                apify.main(self.confirm)
        self.assertFalse(self.out.exists())

    def test_capacity_uses_free_rate_and_minimum_start_fee(self):
        events = {
            "apify-actor-start": {"eventPriceUsd": 0.00005},
            "relationship-result": {"eventTieredPricingUsd": {
                "FREE": {"tieredEventPriceUsd": 0.00015},
                "SILVER": {"tieredEventPriceUsd": 0.00009},
            }},
        }
        pricing = {"pricingPerEvent": {"actorChargeEvents": events}}
        def capacity():
            return apify.estimated_capacity(apify.cost("3"), pricing)

        self.assertEqual(capacity(), 19_999)
        del events["relationship-result"]["eventTieredPricingUsd"]["FREE"]
        self.assertIsNone(capacity())
        for rate in (0, -1, None, "NaN", "Infinity"):
            events["relationship-result"] = {"eventPriceUsd": rate}
            self.assertIsNone(capacity())
        self.assertIsNone(apify.estimated_capacity(apify.cost("3"), {}))

    def test_cost_warning_never_changes_the_run_or_starts_another(self):
        self.actor["pricingInfos"][0]["pricingPerEvent"] = {"actorChargeEvents": {
            "apify-actor-start": {"eventPriceUsd": 0.01},
            "relationship-result": {"eventPriceUsd": 0.4},
        }}
        rows = [self.row, dict(self.row, user_id="2")]
        api = self.responses([{"plan": self.plan}, self.usage, self.actor, self.run, self.run,
                              (rows, 2, 0), ([], 2, 2)])
        with redirect_stdout(io.StringIO()) as notice:
            apify.main(self.confirm)
        text = notice.getvalue()
        self.assertIn("up to 2 profiles", text)
        self.assertIn("matches the estimated spending cap", text)
        self.assertNotIn("as a sample", text)
        self.assertIn("expected count was reached", text)
        self.assertEqual(api.call_count, 7)
        posts = [call.args[0] for call in api.call_args_list if call.args[0].get_method() == "POST"]
        self.assertEqual(len(posts), 1)
        self.assertEqual(json.loads(posts[0].data)["maxItemsPerUser"], 0)
        self.assertEqual(parse_qs(urlsplit(posts[0].full_url).query), {"maxTotalChargeUsd": ["1"]})
        self.assertEqual(len(json.loads(self.out.read_text())), 2)

    def test_profile_limit_notice_only_when_reached(self):
        self.actor["pricingInfos"][0]["pricingPerEvent"] = {"actorChargeEvents": {
            "apify-actor-start": {"eventPriceUsd": 0.01},
            "relationship-result": {"eventPriceUsd": 0.1},
        }}
        for limit in (1, 2):
            self.responses([{"plan": self.plan}, self.usage, self.actor, self.run, self.run,
                            ([self.row], 1, 0), ([], 1, 1)])
            args = self.confirm.copy()
            args[args.index("--limit") + 1] = str(limit)
            with redirect_stdout(io.StringIO()) as notice:
                apify.main(args)
            self.assertEqual("reached the requested profile limit" in notice.getvalue(), limit == 1)
            self.assertNotIn("estimated spending cap", notice.getvalue())
            self.assertNotIn("minimum start fee", notice.getvalue())
            self.out.unlink()

    @patch.object(apify, "PAGE", 2)
    def test_cap_poll_paging_and_private_fields(self):
        answers = [{"plan": self.plan}, self.usage, self.actor, self.run, dict(self.run, status="RUNNING"),
                   self.run, ([self.row, self.row], 3, 0), ([self.row], 3, 2), ([], 3, 3)]
        api = self.responses(answers)
        with patch("time.sleep"):
            apify.main(self.confirm)
        req = api.call_args_list[3].args[0]
        self.assertEqual(req.full_url, f"{apify.BASE}/actors/{apify.ACTOR}/runs?maxTotalChargeUsd=1")
        self.assertEqual(json.loads(req.data), dict(screenNames=["sample"], relationshipType="followers",
                                                   maxItemsPerUser=0, maxProfilesScannedPerUser=0,
                                                   includeRawUser=False))
        rows = json.loads(self.out.read_text())
        self.assertEqual(len(rows), 3)
        self.assertNotIn("extra", rows[0])
        self.assertEqual(rows[0]["user_id"], self.row["user_id"])
        if os.name != "nt":
            self.assertEqual(self.out.stat().st_mode & 0o777, 0o600)
        with patch.object(apify, "request") as api, self.assertRaises(apify.Error):
            apify.main(self.confirm)
        api.assert_not_called()

    def test_resume_uses_only_get(self):
        for answers in [[dict(self.run, actId="other")], [dict(self.run, status="FAILED")],
                        [self.run, ([], 0, 0)],
                        [self.run, ([dict(self.row, relationship_type="followings")], 1, 0)]]:
            self.responses(answers)
            with self.assertRaises(apify.Error):
                apify.main(self.resume)
            self.assertFalse(self.out.exists())
        api = self.responses([self.run, ([self.row], 1, 0), ([], 1, 1)])
        with redirect_stdout(io.StringIO()) as notice:
            apify.main(self.resume)
        self.assertNotIn("sample", notice.getvalue())
        self.assertTrue(all(call.args[0].get_method() == "GET" for call in api.call_args_list))

    def test_reduced_page_cap_saves_all_twelve(self):
        rows = [dict(self.row, user_id=str(i)) for i in range(12)]
        api = self.responses([self.run, (rows[:5], 12, 0), (rows[5:10], 12, 5),
                              (rows[10:], 12, 10), ([], 12, 12)])
        apify.main(self.resume)
        self.assertEqual([row["user_id"] for row in json.loads(self.out.read_text())],
                         [row["user_id"] for row in rows])
        queries = [parse_qs(urlsplit(c.args[0].full_url).query) for c in api.call_args_list[1:]]
        self.assertEqual([q["offset"][0] for q in queries], ["0", "5", "10", "12"])

    def test_bad_pagination_never_publishes_partial_output(self):
        first = ([self.row], 2, 0)
        other = dict(self.row, user_id="2")
        for pages in [
            [first, ([], 2, 1)],                         # Premature empty page
            [first, ([self.row], 2, 1)],                 # Repeated page
            [first, ([other], 2, 0)],                    # Offset ignored
            [first, ([other], 3, 1)],                    # Changing total
            [([self.row], None, 0)],                     # Missing count
            [([self.row, other], 1, 0)],                 # Too many rows
        ]:
            self.responses([self.run] + pages)
            with self.assertRaisesRegex(apify.Error, "--run-id"):
                apify.main(self.resume)
            self.assertFalse(self.out.exists())

    def test_storage_denied_recovery_never_restarts(self):
        denied = HTTPError("https://example.invalid/secret", 403, "sensitive response", {}, None)
        api = self.responses([{"plan": self.plan}, self.usage, self.actor, self.run, self.run,
                              ([self.row], 2, 0), denied])
        with self.assertRaises(apify.Error) as failure:
            apify.main(self.confirm)
        msg = str(failure.exception)
        for text in ("403", "default run storages", "--run-id"):
            self.assertIn(text, msg)
        for private in ("mock-only", "secret", "sensitive", self.run["id"]):
            self.assertNotIn(private, msg)
        self.assertFalse(self.out.exists())
        self.assertEqual(sum(c.args[0].get_method() == "POST" for c in api.call_args_list), 1)
        resumed = self.responses([self.run, ([self.row, dict(self.row, user_id="2")], 2, 0), ([], 2, 2)])
        apify.main(self.resume)
        self.assertTrue(all(c.args[0].get_method() == "GET" for c in resumed.call_args_list))
        self.assertEqual(len(json.loads(self.out.read_text())), 2)

    def test_resume_errors_preserve_privacy_and_never_relaunch(self):
        for status in (401, 403, 404, 429, 500):
            with self.subTest(status=status):
                failure = HTTPError("https://example.invalid/secret", status, "hidden error", {}, None)
                api = self.responses([failure])
                with self.assertRaisesRegex(apify.Error, "--run-id") as msg:
                    apify.main(self.resume)
                self.assertTrue(all(c.args[0].get_method() == "GET" for c in api.call_args_list))
                self.assertNotIn("secret", str(msg.exception))
                self.assertNotIn("hidden error", str(msg.exception))
                self.assertFalse(self.out.exists())

    def test_token_only_in_authorization_header(self):
        with patch.dict(os.environ, {"APIFY_TOKEN": "mock-only"}), patch.object(apify, "build_opener") as client:
            client.return_value.open.return_value.__enter__.return_value = io.BytesIO(b'{"data": {}}')
            apify.request("/users/me")
            req = client.return_value.open.call_args.args[0]
        self.assertNotIn("mock-only", req.full_url)
        self.assertEqual(req.get_header("Authorization"), "Bearer mock-only")


if __name__ == "__main__":
    unittest.main()
