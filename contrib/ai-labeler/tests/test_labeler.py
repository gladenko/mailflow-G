import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import labeler


class LabelerTests(unittest.TestCase):
    def test_shipping_label_is_allowlisted(self):
        self.assertEqual(labeler.LABELS["SHIPMENTS"], "AI/Spedizioni")

    def test_json_response_accepts_multiple_labels(self):
        raw = json.dumps({"labels": ["AMAZON", "ORDERS", "SHIPMENTS"], "custom_tags": [], "confidence": 0.97})
        labels, custom_tags, confidence = labeler.parse_model_result(raw, 0.88, 0.96)
        self.assertEqual(labels, ["AMAZON", "ORDERS", "SHIPMENTS"])
        self.assertEqual(custom_tags, [])
        self.assertEqual(confidence, 0.97)

    def test_spam_review_uses_stricter_threshold(self):
        raw = '```json\n{"labels":["NEWSLETTER","SPAM_REVIEW"],"custom_tags":[],"confidence":0.91}\n```'
        labels, custom_tags, _ = labeler.parse_model_result(raw, 0.88, 0.96)
        self.assertEqual(labels, ["NEWSLETTER"])
        self.assertEqual(custom_tags, [])

    def test_new_travel_tag_is_created_only_at_high_confidence(self):
        raw = json.dumps({"labels": ["ORDERS"], "custom_tags": ["Viaggio"], "confidence": 0.95})
        labels, custom_tags, _ = labeler.parse_model_result(raw, 0.88, 0.96, 0.92, set())
        self.assertEqual(labels, ["ORDERS"])
        self.assertEqual(custom_tags, ["Viaggio"])
        low, _, _ = labeler.parse_model_result(raw.replace("0.95", "0.90"), 0.88, 0.96, 0.92, set())
        self.assertEqual(low, ["ORDERS"])
        self.assertEqual(labeler.parse_model_result(raw.replace("0.95", "0.90"), 0.88, 0.96, 0.92, set())[1], [])

    def test_existing_custom_tag_is_reused_and_normalized(self):
        raw = json.dumps({"labels": [], "custom_tags": ["viaggi"], "confidence": 0.90})
        _, custom_tags, _ = labeler.parse_model_result(raw, 0.88, 0.96, 0.92, {"Viaggi"})
        self.assertEqual(custom_tags, ["Viaggi"])

    def test_unsafe_dynamic_tag_is_rejected(self):
        for name in ["../Trash", "News/2026", "<script>", "x"]:
            self.assertIsNone(labeler.normalize_custom_tag(name, set()))

    def test_unknown_labels_and_invalid_json_are_rejected(self):
        labels, custom_tags, _ = labeler.parse_model_result('{"labels":["NOT_ALLOWED"],"custom_tags":[],"confidence":0.99}', 0.8, 0.95)
        self.assertEqual(labels, [])
        self.assertEqual(custom_tags, [])
        self.assertEqual(labeler.parse_model_result("not json", 0.8, 0.95), ([], [], 0.0))

    def test_html_body_ignores_script_content_and_collects_attachment_names(self):
        body, attachments = labeler.body_text({
            "html": "<p>Shipment dispatched</p><script>ignore me</script>",
            "attachments": [{"filename": "tracking.pdf"}],
        }, 1000)
        self.assertIn("Shipment dispatched", body)
        self.assertNotIn("ignore me", body)
        self.assertEqual(attachments, ["tracking.pdf"])

    def test_plain_body_is_preferred(self):
        body, _ = labeler.body_text({"text": "Your parcel shipped.", "html": "<p>HTML</p>"}, 1000)
        self.assertEqual(body, "Your parcel shipped.")

    def test_date_parser_accepts_iso_and_epoch(self):
        self.assertEqual(labeler.parse_date(1_700_000_000), 1_700_000_000)
        self.assertEqual(labeler.parse_date(1_700_000_000_000), 1_700_000_000)
        self.assertAlmostEqual(labeler.parse_date("2023-11-14T22:13:20Z"), 1_700_000_000)
        self.assertAlmostEqual(labeler.parse_date("Tue, 14 Nov 2023 22:13:20 +0000"), 1_700_000_000)

    def test_sync_recent_feedback_stores_only_inbox_corrections_locally(self):
        event = {
            "id": 12,
            "message_id": "11111111-1111-4111-8111-111111111111",
            "tag_name": "AI/Viaggi",
            "applied": True,
            "created_at": labeler.dt.datetime.now(labeler.dt.timezone.utc).isoformat(),
        }

        class FakeClient:
            def __init__(self):
                self.calls = []

            def recent_feedback(self, after_id, limit):
                self.calls.append((after_id, limit))
                return [event] if after_id == 0 else []

            def get_message(self, _message_id):
                return {"folder": "INBOX", "subject": "Weekend booking", "from_name": "Travel"}

            def get_body(self, _message_id):
                return {"text": "Hotel booking confirmation"}

        with tempfile.TemporaryDirectory() as tmp:
            conn = labeler.init_state(Path(tmp) / "state.sqlite3")
            client = FakeClient()
            self.assertEqual(labeler.sync_recent_feedback(client, conn), 1)
            self.assertEqual(client.calls, [(0, 100)])
            examples = labeler.recent_feedback_examples(conn)
            self.assertEqual(examples[0]["human_correction"], {"action": "added", "custom_tag": "Viaggi"})
            self.assertEqual(examples[0]["email"]["body"], "Hotel booking confirmation")
            self.assertEqual(conn.execute("SELECT value FROM meta WHERE key='feedback_cursor'").fetchone()[0], "12")
            conn.close()

    def test_recent_feedback_examples_keep_latest_action_and_expire_after_seven_days(self):
        now = time.time()
        context = json.dumps({"subject": "Hotel booking", "body": "travel mail"})
        with tempfile.TemporaryDirectory() as tmp:
            conn = labeler.init_state(Path(tmp) / "state.sqlite3")
            conn.executemany(
                "INSERT INTO feedback_examples(event_id,message_id,tag_path,applied,event_at,context) VALUES(?,?,?,?,?,?)",
                [
                    (1, "m1", "AI/Viaggi", 1, now - 60, context),
                    (2, "m1", "AI/Viaggi", 0, now - 30, context),
                    (3, "m2", "AI/Salute", 1, now - 8 * 86400, context),
                ],
            )
            conn.commit()
            examples = labeler.recent_feedback_examples(conn)
            self.assertEqual(len(examples), 1)
            self.assertEqual(examples[0]["human_correction"], {"action": "removed", "custom_tag": "Viaggi"})
            prompt = labeler.message_context({}, "new mail", [], {"Viaggi"}, examples)
            self.assertIn('"action": "removed"', prompt)
            conn.close()

    def test_state_db_uses_rollback_journal_on_bind_mount(self):
        with tempfile.TemporaryDirectory() as tmp:
            conn = labeler.init_state(Path(tmp) / "state.sqlite3")
            self.assertEqual(conn.execute("PRAGMA journal_mode").fetchone()[0].lower(), "delete")
            conn.close()

    def test_wall_timeout_interrupts_a_stalled_request(self):
        start = time.monotonic()
        with self.assertRaises(TimeoutError):
            labeler.run_with_wall_timeout(lambda: time.sleep(3), 1)
        self.assertLess(time.monotonic() - start, 2)

    def test_mailflow_client_uses_token_and_label_only_endpoint(self):
        with patch.dict("os.environ", {"MAILFLOW_BASE_URL": "https://mail.example.test"}), patch.object(labeler, "read_secret", return_value="masked-token"), patch.object(labeler, "http_json", return_value={"applied": True}) as request:
            client = labeler.MailFlowClient()
            result = client.add_label("11111111-1111-4111-8111-111111111111", "AI/Spedizioni")
        self.assertTrue(result["applied"])
        self.assertEqual(request.call_args.args[0], "POST")
        self.assertIn("/api/mail/messages/11111111-1111-4111-8111-111111111111/ai-labels", request.call_args.args[1])
        self.assertEqual(request.call_args.args[3], {"label": "AI/Spedizioni"})

    def test_mailflow_client_reads_feedback_from_narrow_tag_endpoint(self):
        events = [{"id": 5, "tag_name": "AI/Viaggi", "applied": True}]
        with patch.dict("os.environ", {"MAILFLOW_BASE_URL": "https://mail.example.test"}), patch.object(labeler, "read_secret", return_value="masked-token"), patch.object(labeler, "http_json", return_value=events) as request:
            client = labeler.MailFlowClient()
            self.assertEqual(client.recent_feedback(4, 20), events)
        self.assertEqual(request.call_args.args[0], "GET")
        self.assertEqual(request.call_args.args[1], "https://mail.example.test/api/tags/feedback?afterId=4&limit=20")

    def test_mailflow_client_allows_only_local_http_tunnel(self):
        for base in ["http://127.0.0.1:34989", "http://host.docker.internal:34989"]:
            with patch.dict("os.environ", {"MAILFLOW_BASE_URL": base}), patch.object(labeler, "read_secret", return_value="masked-token"):
                self.assertEqual(labeler.MailFlowClient().base, base)
        for base in ["http://posta.example.test", "http://host.docker.internal:4000"]:
            with patch.dict("os.environ", {"MAILFLOW_BASE_URL": base}):
                with self.assertRaises(ValueError):
                    labeler.MailFlowClient()


if __name__ == "__main__":
    unittest.main()
