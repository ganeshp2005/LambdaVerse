import unittest
from backend.handler import route, Demo, authorized


class DemoTests(unittest.TestCase):
    def setUp(self):
        self.demo = Demo()
        self.path = "/functions/test"
        self.cfg = dict(
            name="test",
            runtime="python3.13",
            description="",
            memory=256,
            timeout=5,
            architecture="arm64",
            handler="index.handler",
            template="hello_world",
        )
        self.post("/functions", self.cfg)

    def post(self, path, d=None):
        return route(self.demo, "POST", path, d or {}, {})

    def test_lifecycle(self):
        p = self.path
        self.assertRaises(ValueError, self.post, p + "/invoke")
        self.post(p + "/deploy")
        self.assertEqual(self.post(p + "/invoke")["output"]["message"], "Hello, world!")
        for t in ("s3", "api", "schedule"):
            self.post(
                p + "/triggers", dict(type=t, enabled=True, rate="rate(1 minute)")
            )
        self.post("/upload", dict(id="test", file="test.txt", data="YQ=="))
        self.post(p + "/invoke", dict(source="api"))
        self.demo.db["test"]["triggers"]["schedule"]["next"] = 0
        self.demo.tick()
        self.assertEqual(self.demo.logs("test", 1)["rows"][0]["source"], "schedule")
        self.assertEqual(len(self.demo.metrics("test", 1)), 4)
        self.assertRaises(ValueError, route, self.demo, "DELETE", p, {}, {})
        route(self.demo, "DELETE", p, {"confirm": "test"}, {})
        self.assertFalse(self.demo.db)

    def test_demo_edit_and_redeploy(self):
        self.post(self.path + "/deploy")
        cfg = self.cfg | {"code": 'def handle(event):\n    return {"value":event.get("n") + 1}'}
        route(self.demo, "PUT", self.path, cfg, {})
        self.assertIn("message", self.post(self.path + "/invoke")["output"])
        self.post(self.path + "/deploy")
        self.assertEqual(self.post(self.path + "/invoke", {"input":{"n":3}})["output"], {"value":4})
        self.assertFalse(self.post(self.path + "/invoke")["ok"])
        for bad in ["import os", "def handle(event):\n    return open('test')"]:
            with self.assertRaises(ValueError):
                route(self.demo, "PUT", self.path, self.cfg | {"code":bad}, {})

    def test_remove_and_disable(self):
        self.post(self.path + "/deploy")
        p = self.path + "/triggers"
        for kind in ("s3", "api", "schedule"):
            self.post(p, {"type":kind, "enabled":True})
            self.post(p, {"type":kind, "enabled":False})
            self.assertFalse(self.demo.db["test"]["triggers"][kind]["enabled"])
            route(self.demo, "DELETE", p+"/"+kind, {"confirm":kind}, {})
        self.assertEqual(route(self.demo,"GET",p,{},{}), {})

    def test_validation(self):
        for change in [
            dict(template="evil"),
            dict(memory=2048),
            dict(timeout=-2),
            dict(handler="foo.bar"),
        ]:
            self.assertRaises(
                ValueError, route, self.demo, "PUT", self.path, self.cfg | change, {}
            )
        self.assertFalse(authorized({}))
        self.post(self.path + "/deploy")
        self.assertRaises(
            ValueError,
            self.post,
            "/schedules",
            dict(id="test", rate="rate(0 minutes)", enabled=True),
        )
        self.post(self.path + "/triggers", dict(type="s3", enabled=True))
        self.assertRaises(
            ValueError,
            self.post,
            "/upload",
            dict(id="test", file="bad.exe", data="YQ=="),
        )
