"""Offline checks. No Apify account or credentials required."""

import io
import json
import os
import tempfile
import unittest
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
from unittest.mock import patch

from scripts import apify


class ExportTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.out = Path(folder.name) / "private" / "demo.json"
        self.base = ["--output", str(self.out)]
        self.command = self.base + ["sample", "--limit", "0", "--max-usd", "1"]
        self.confirm = self.command + ["--credit-usd", "2", "--confirm"]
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

    def test_read_balance_only(self):
        out = io.StringIO()
        usage = dict(self.usage, current=dict(monthlyUsageUsd=1.009))
        with patch.object(apify, "request", side_effect=[{"plan": self.plan}, usage]) as api, redirect_stdout(out):
            apify.main(["--check-credit"])
        self.assertIn("USD 3.99", out.getvalue())
        self.assertEqual(api.call_count, 2)
        self.assertFalse(self.out.exists())

    def test_dry_run_does_nothing(self):
        with patch.object(apify, "request") as api, redirect_stdout(io.StringIO()):
            apify.main(self.command)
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
                   self.run, [self.row, self.row], [self.row]]
        with patch.object(apify, "request", side_effect=answers) as api, patch("time.sleep"):
            apify.main(self.confirm)
        route, query, body = api.call_args_list[3].args
        self.assertEqual(route, f"/actors/{apify.ACTOR}/runs")
        self.assertEqual(query, {"maxTotalChargeUsd": "1"})
        self.assertEqual(body, dict(screenNames=["sample"], relationshipType="followers",
                                    maxItemsPerUser=0, includeRawUser=False))
        self.assertEqual(api.call_args_list[-1].args[1]["offset"], 2)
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
        resume = self.base + ["--run-id", "demo", "--confirm"]
        for answers in [[dict(self.run, actId="other")], [dict(self.run, status="FAILED")],
                        [self.run, []], [self.run, [dict(self.row, relationship_type="followings")]]]:
            with patch.object(apify, "request", side_effect=answers), self.assertRaises(apify.Error):
                apify.main(resume)
            self.assertFalse(self.out.exists())
        with patch.object(apify, "request", side_effect=[self.run, [self.row]]) as api:
            apify.main(resume)
        self.assertTrue(all(len(call.args) == 2 for call in api.call_args_list))

    def test_token_only_in_authorization_header(self):
        with patch.dict(os.environ, {"APIFY_TOKEN": "mock-only"}), patch.object(apify, "build_opener") as client:
            client.return_value.open.return_value.__enter__.return_value = io.BytesIO(b'{"data": {}}')
            apify.request("/users/me")
            req = client.return_value.open.call_args.args[0]
        self.assertNotIn("mock-only", req.full_url)
        self.assertEqual(req.get_header("Authorization"), "Bearer mock-only")


if __name__ == "__main__":
    unittest.main()
