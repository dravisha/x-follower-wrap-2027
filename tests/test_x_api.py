"""Offline tests for scripts/x-api.py, using fake HTTP responses only."""

from contextlib import redirect_stderr, redirect_stdout
from importlib.util import module_from_spec, spec_from_file_location
from io import StringIO
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch, Mock
from urllib.parse import parse_qs, urlsplit


spec = spec_from_file_location("x_api", Path(__file__).resolve().parents[1] / "scripts/x-api.py")
api = module_from_spec(spec)
spec.loader.exec_module(api)


def response(payload, code=200):
    result = Mock(status=code)
    result.read.return_value = json.dumps(payload).encode()
    return result


def page(cursor=None):
    return response({
        "data": [{"id": "90071992547409931", "username": "demo_follower",
                  "name": "Example", "description": "Design", "protected": True}],
        "meta": {"result_count": 1, "next_token": cursor},
    })


class XApiTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.file = Path(directory.name) / "test.json"
        mock_connection = patch.object(api.http.client, "HTTPSConnection")
        self.http = mock_connection.start()
        self.addCleanup(mock_connection.stop)
        self.client = self.http.return_value
        self.lookup = response({"data": {"id": "723", "username": "demo"}})

    def invoke(self, *params, token="test-value"):
        output = StringIO()
        with patch.dict(os.environ, {"X_BEARER_TOKEN": token}), redirect_stdout(output), redirect_stderr(output):
            result = api.main(["@demo", "--output", str(self.file), *params])
        self.assertNotIn("test-value", output.getvalue())
        return result, output.getvalue()

    def test_no_request_without_confirmation_token_or_new_filename(self):
        self.assertEqual(self.invoke()[0], 0)
        self.assertEqual(self.invoke("--confirm", token="")[0], 1)
        self.assertFalse(self.file.exists())
        self.file.write_text("preserved")
        self.assertEqual(self.invoke("--confirm")[0], 1)
        self.assertEqual(self.file.read_text(), "preserved")
        self.http.assert_not_called()

    def test_pagination_and_exact_resource_cap(self):
        self.client.getresponse.side_effect = [self.lookup, page("next+a"), page("more")]
        status, message = self.invoke("--limit", "2", "--confirm")
        self.assertEqual(status, 0)
        self.assertIn("limit", message)
        self.assertEqual(self.client.request.call_count, 3)
        calls = self.client.request.call_args_list
        self.assertIn("/2/users/by/username/demo?", calls[0].args[1])
        final = urlsplit(calls[-1].args[1])
        self.assertEqual(final.path, "/2/users/723/followers")
        self.assertEqual(parse_qs(final.query), {
            "max_results": ["1"], "pagination_token": ["next+a"],
            "user.fields": ["description,protected"],
        })
        self.assertEqual(json.loads(self.file.read_text())[0], {
            "user_id": "90071992547409931", "screen_name": "demo_follower",
            "source_screen_name": "demo", "relationship_type": "followers",
            "name": "Example", "description": "Design", "protected": True,
        })

    def test_do_not_follow_redirects_or_print_raw_errors(self):
        self.client.getresponse.return_value = response({"detail": "test-value"}, 302)
        self.assertEqual(self.invoke("--confirm")[0], 1)
        self.assertFalse(self.file.exists())
        self.assertEqual(self.http.call_count, 1)

    def test_rate_limited_after_page_one(self):
        self.client.getresponse.side_effect = [self.lookup, page("c"), response({}, 429)]
        status, message = self.invoke("--confirm")
        self.assertEqual(status, 1)
        self.assertIn("Partial", message)
        self.assertIn("429", message)
        self.assertEqual(len(json.loads(self.file.read_text())), 1)

    def test_end_of_results(self):
        self.client.getresponse.side_effect = [self.lookup, page()]
        status, message = self.invoke("--confirm")
        self.assertEqual(status, 0)
        self.assertIn("end", message)
        self.assertEqual(self.http.call_count, 2)

    def test_repeated_cursor_stops_fetch(self):
        self.client.getresponse.side_effect = [self.lookup, page("same"), page("same")]
        status, message = self.invoke("--confirm")
        self.assertEqual(status, 1)
        self.assertIn("repeated", message)


if __name__ == "__main__":
    unittest.main()
