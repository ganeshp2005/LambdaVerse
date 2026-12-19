import time, uuid, datetime
from .validators import templates
from .demo_editor import run
from .event_manager import minutes


class Demo:
    def __init__(self):
        self.db = {}
        self.history = {}

    def save(self):
        pass

    def deploy(self, n, c):
        return {"arn": "demo://lambda/" + n, "status": "Active"}

    def refresh(self, n):
        pass

    def delete(self, n):
        self.history.pop(n, None)

    def trigger(self, n, t, v):
        if t == "schedule":
            v["next"] = time.time() + minutes(v["rate"]) * 60

    def upload(self, n, f, raw):
        return self.invoke(
            n, "s3", {"Records": [{"s3": {"object": {"key": f, "size": len(raw)}}}]}
        )

    def invoke(self, n, source, event):
        start = time.perf_counter()
        live = self.db[n]["live"]
        template = live["template"]
        try:
            output = run(template, live.get("code", templates[template]), event)
            ok = True
        except Exception as e:
            output = {"error": str(e)}
            ok = False
        row = dict(
            id=str(uuid.uuid4()),
            name=n,
            source=source,
            time=int(time.time() * 1000),
            input=event,
            output=output,
            ok=ok,
            duration=round((time.perf_counter() - start) * 1000, 3),
        )
        self.history[n] = [row] + self.history.get(n, [])[:499]
        return row

    def tick(self):
        for n, c in self.db.items():
            v = c["triggers"].get("schedule")
            if v and v["enabled"] and time.time() >= v["next"]:
                self.trigger(n, "schedule", v)
                self.invoke(
                    n,
                    "schedule",
                    {
                        "source": "aws.events",
                        "time": datetime.datetime.now(
                            datetime.timezone.utc
                        ).isoformat(),
                    },
                )

    def logs(self, n, h):
        rows = [
            r
            for r in self.history.get(n, [])
            if r["time"] > 1000 * (time.time() - 3600 * h)
        ]
        return dict(
            rows=rows,
            next=self.db[n]["triggers"].get("schedule", {}).get("next"),
            logs=[
                "DEMO " + r["id"] + " " + r["source"] + " " + str(r["duration"]) + " ms"
                for r in rows
            ],
        )

    def metrics(self, n, h):
        return [
            dict(
                time=r["time"],
                invocations=1,
                errors=int(not r["ok"]),
                duration=r["duration"],
                concurrency=1,
                throttles=0,
            )
            for r in self.logs(n, h)["rows"][::-1]
        ]
