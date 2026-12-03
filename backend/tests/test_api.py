import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.main import create_app


class RelayApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.dist = root / "dist"
        (self.dist / "assets").mkdir(parents=True)
        (self.dist / "index.html").write_text('<div id="root"></div>', encoding="utf-8")
        (self.dist / "assets" / "app.js").write_text("export {}", encoding="utf-8")
        self.app = create_app(root / "db" / "relay.sqlite3", self.dist)
        self.client = self.enterContext(TestClient(self.app))

    def create_payload(self):
        return {
            "request_id": str(uuid4()),
            "title": "Elevated checkout latency",
            "service": "Payments API",
            "priority": "P2",
        }

    def test_seed_is_stable_and_private(self):
        first = self.client.post("/api/workspace")
        self.assertEqual(first.status_code, 200)
        self.assertIn("HttpOnly", first.headers["set-cookie"])
        self.assertEqual(first.json(), self.client.post("/api/workspace").json())
        self.assertGreater(len(first.json()["incidents"]), 20)
        new = self.client.post("/api/incidents", json=self.create_payload()).json()
        with TestClient(self.app) as visitor:
            own = visitor.post("/api/workspace").json()
            self.assertNotIn(new["id"], [i["id"] for i in own["incidents"]])
            update = {"version": 1, "status": "Resolved", "owner": "Maya Chen"}
            self.assertEqual(
                visitor.patch("/api/incidents/" + str(new["id"]), json=update).status_code, 404
            )

    def test_create_is_validated_and_safe_to_retry(self):
        payload = self.create_payload()
        self.assertEqual(self.client.post("/api/incidents", json=payload).status_code, 401)
        before = self.client.post("/api/workspace").json()
        for wrong in (
            {"title": "   "},
            {"priority": "P9"},
            {"service": "Fake service"},
            {"unknown": 1},
        ):
            with self.subTest(wrong=wrong):
                self.assertEqual(
                    self.client.post("/api/incidents", json=payload | wrong).status_code, 422
                )
        first = self.client.post("/api/incidents", json=payload)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json(), self.client.post("/api/incidents", json=payload).json())
        self.assertEqual(
            len(self.client.post("/api/workspace").json()["incidents"]),
            len(before["incidents"]) + 1,
        )

    def test_resolution_reopen_and_notes_preserve_history(self):
        self.client.post("/api/workspace")
        item = self.client.post("/api/incidents", json=self.create_payload()).json()
        url = f"/api/incidents/{item['id']}"
        values = {
            "version": 1,
            "status": "Resolved",
            "owner": "Maya Chen",
            "note": "Confirmed recovery.",
        }
        closed = self.client.patch(url, json=values).json()
        self.assertEqual(closed["version"], 2)
        self.assertIsNotNone(closed["resolved_at"])
        self.assertEqual(closed["history"][-1]["status"], "Resolved")
        self.assertEqual(closed["history"][-1]["note"], "Confirmed recovery.")
        self.assertEqual(self.client.patch(url, json=values).status_code, 409)
        reopened = self.client.patch(
            url, json=values | {"version": 2, "status": "Monitoring", "note": ""}
        ).json()
        self.assertIsNone(reopened["resolved_at"])
        self.assertEqual(
            [e["status"] for e in reopened["history"]], [None, "Resolved", "Monitoring"]
        )
        noop = {"version": 3, "status": "Monitoring", "owner": "Maya Chen", "note": " "}
        self.assertEqual(self.client.patch(url, json=noop).status_code, 422)
        note = self.client.patch(url, json=noop | {"note": "Second sample stable."}).json()
        self.assertEqual(note["history"][-1]["summary"], "Response note added")
        self.assertEqual(note["version"], 4)

    def test_spa_deep_links_assets_api_and_health(self):
        self.assertEqual(self.client.get("/api/health").json(), {"status": "ok"})
        self.assertFalse(self.client.cookies)
        for path in ("/", "/incidents?q=checkout&incident=1048"):
            self.assertIn('id="root"', self.client.get(path).text)
        self.assertEqual(self.client.get("/assets/app.js").status_code, 200)
        for path in ("/api/missing", "/assets/missing.js", "/unknown"):
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_independent_browsers_can_edit_the_same_seed_id(self):
        self.client.post("/api/workspace")
        with TestClient(self.app) as visitor:
            visitor.post("/api/workspace")
            first = {"version": 1, "status": "Resolved", "owner": "Maya Chen"}
            other = {"version": 1, "status": "Monitoring", "owner": "Arun Rao"}
            self.assertEqual(self.client.patch("/api/incidents/1048", json=first).status_code, 200)
            self.assertEqual(visitor.patch("/api/incidents/1048", json=other).status_code, 200)
            self.assertEqual(
                self.client.post("/api/workspace").json()["incidents"][0]["status"], "Resolved"
            )
            self.assertEqual(
                visitor.post("/api/workspace").json()["incidents"][0]["status"], "Monitoring"
            )
