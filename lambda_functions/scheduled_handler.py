def handle(event):
    return {
        "task": "Complete",
        "scheduled": event.get("source") == "aws.events",
        "time": event.get("time"),
    }
