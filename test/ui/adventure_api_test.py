"""Run from repo root via python -m unittest discover -s test/ui -p '*_test.py' in a fresh process."""
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

from fastapi.testclient import TestClient

temp = tempfile.TemporaryDirectory()
os.environ.update(ENV="development", DATABASE_URL=f"sqlite:///{temp.name}/verify.db",
                  ALLOWED_HOSTS="testserver", ENABLE_PUBLIC_DEMO_USER="false")
from main import app
from adventure import LEVELS
import atexit
from database import engine
atexit.register(engine.dispose)


class AdventureTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        user = {"username": self._testMethodName, "password": "local-only-test"}
        self.assertEqual(self.client.post("/api/register", json=user).status_code, 200)
        result = self.client.post("/api/login", json=user).json()
        self.headers = {"Authorization": "Bearer " + result["access_token"]}
        self.sid = ""
        self.sid = self.post("load")["state"]["sid"]

    def post(self, action, status=200, **params):
        resp = self.client.post("/api/adventure/laclong", headers=self.headers,
                                json=dict(action=action, sid=self.sid, **params))
        self.assertEqual(resp.status_code, status, resp.text)
        return resp.json()

    def exercises(self, *stages):
        c = LEVELS["laclong"]
        locations = {item["id"]: item["at"] for item in [c["npc"], *c["items"], *c["places"].values()]}
        for stage in c["plan"]:
            if stage["id"] not in stages:
                continue
            for k in stage["keys"]:
                q = c["questions"][k]
                args = dict(key=k, pos=locations[stage["at"]])
                if k == "a3":
                    self.post("study", choice=0, **args)
                    self.post("study", 409, key="a4", choice=0)
                self.post("study", choice=q["correct"], **args)

    def test_lock(self):
        self.assertEqual(self.client.post("/api/adventure/laclong",json={"action":"load"}).status_code,401)
        self.post("answer", 409, choice=0)
        self.post("accept", 409, pos=[0,1])
        self.post("start", avatar="male")
        self.post("save", 409, pos=[95,-25])
        self.post("save", 422, xp=20)
        self.post("collect", 409, item="eggs", pos=[0,-12])
        self.post("accept", 409)
        self.post("accept",pos=[0,3])
        self.post("play",409)
        self.post("study",409,key="e1",choice=0)
        self.exercises("pre","family")
        self.post("play")
        self.post("pulse",409,watched=189.219,ended=True)
        self.assertFalse(self.post("load")["state"]["viewed"])

    def test_reward(self):
        c=LEVELS["laclong"]
        self.post("start",avatar="female")
        self.post("accept",pos=[0,3])
        self.exercises("pre","family")
        with patch("adventure.time") as clock:
            clock.time.return_value=1000
            self.post("play")
            for n in range(4,189,4):
                clock.time.return_value=1000+n
                self.post("pulse", watched=n)
            self.assertEqual(self.post("pulse",watched=90)["state"]["ranges"],[[0,188]])
            clock.time.return_value=1190
            self.assertTrue(self.post("pulse",watched=c["video"]["duration"],ended=True)["state"]["viewed"])
        self.post("answer",409,choice=0)
        self.post("collect",409,item="sea")
        self.exercises("eggs","forest","sea")
        self.post("answer",409,choice=0,pos=[0,-19])
        self.exercises("comment","order","evidence","bridge","post")
        self.assertFalse(self.post("answer",choice=1,pos=[0,-19])["state"]["completed"])
        with ThreadPoolExecutor(max_workers=3) as pool:
            replies=list(pool.map(lambda i:self.post("answer",choice=0,pos=[0,-19]),range(3)))
        self.assertEqual(sum(r["awarded"] for r in replies),c["xp"])
        saved=self.post("load")["state"]
        self.assertEqual((saved["attempts"],len(saved["cards"]),len(saved["found"])),(2,4,3))
        self.assertEqual(saved["study"]["answers"]["a3"], dict(first=0,last=2,count=2))
        self.post("study",409,key="r10",choice=0)
        with patch("adventure.time") as clock:
            clock.time.return_value=saved["study"]["finishedAt"]/1000 + 86401
            self.post("study",key="r10",choice=0)
            self.post("study",409,key="r30",choice=0)
        profile=self.client.get("/api/profile",headers=self.headers).json()
        self.assertEqual((profile["xp"],profile["free_left"],profile["played"]["myth"]),(145,5,1))
        self.assertTrue(profile["event_progress"]["laclong"]["completed"])
        self.assertEqual(len([j for j in profile["journal"] if j["type"]=="complete"]),1)
