import json, time
from index_template import handle


def handler(event, context):
    start = time.perf_counter()
    source = event.get("_source")
    if source:
        event = event["payload"]
    else:
        source = "schedule" if event.get("source") == "aws.events" else "s3"
    row = dict(
        id=context.aws_request_id,
        source=source,
        time=int(time.time() * 1000),
        input=event,
    )
    try:
        row.update(output=handle(event), ok=True)
        return row
    except Exception as e:
        row.update(output={"error": type(e).__name__}, ok=False)
        raise
    finally:
        row["duration"] = round(1000 * (time.perf_counter() - start), 3)
        # Never send input bodies or echoed content to CloudWatch.
        safe = dict(
            row,
            input="[omitted]",
            output="[omitted]" if source in ("api", "manual") else row["output"],
        )
        if source == "s3":
            from urllib.parse import unquote_plus
            safe["objectKey"] = unquote_plus(event["Records"][0]["s3"]["object"]["key"])
        print("LV_RESULT " + json.dumps(safe))


main = handler
