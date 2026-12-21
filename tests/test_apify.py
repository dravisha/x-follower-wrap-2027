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
        self.command = self.base + ["sample", "--limit", "0", "--max-usd", "1"]
        self.confirm = self.command + ["--credit-usd", "2", "--confirm"]
        self.resume = self.base + ["--run-id", "demo", "--confirm"]
        self.run = dict(id="demo", actId=apify.ACTOR, status="SUCCEEDED", defaultDatasetId="data")
        self.row = dict(status="success", relationship_type="followers", source_screen_name="Sample",
                        user_id="9007199254740993", screen_name="invented", description="Hi", extra="omit")
        self.plan = dict(tier="FREE", monthlyBasePriceUsd=0, monthlyUsageCreditsUsd=5)
        self.usage = dict(limits=dict(maxMonthlyUsageUsd=5), current=dict(monthlyUsageUsd=1))
        self.actor = dict(pricingInfos=[
            dict(startedAt="2020-01-01T00:00:00Z", pricingModel="PAY_PER_EVENT"),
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

    def test_read_balance_only(self):
        out = io.StringIO()
        usage = dict(self.usage, current=dict(monthlyUsageUsd=1.009))
        with patch.object(apify, "request", side_effect=[{"plan": self.plan}, usage]) as api, redirect_stdout(out):
            apify.main(["--check-credit"])
        self.assertIn("USD 3.99", out.getvalue())
        self.assertIn("default run storages", out.getvalue())
        self.assertEqual(api.call_count, 2)
        self.assertFalse(self.out.exists())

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
                                                   maxItemsPerUser=0, includeRawUser=False))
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
        apify.main(self.resume)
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
