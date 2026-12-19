import boto3, time, json, datetime as dt


class Monitoring:
    def logs(self, n, h):
        client = boto3.client("logs")
        rows = []
        logs = []
        try:
            group = "/aws/lambda/" + self.prefix + n
            streams = client.describe_log_streams(
                logGroupName=group, orderBy="LastEventTime", descending=True, limit=5
            )
            for s in streams["logStreams"]:
                result = client.get_log_events(
                    logGroupName=group,
                    logStreamName=s["logStreamName"],
                    startTime=int((time.time() - 3600 * h) * 1000),
                    limit=100,
                    startFromHead=False,
                )
                for e in result["events"]:
                    line = e["message"].strip()
                    logs.append(line)
                    if line.startswith("LV_RESULT "):
                        rows.append(json.loads(line[10:]))
        except client.exceptions.ResourceNotFoundException:
            pass
        return dict(rows=sorted(rows, key=lambda r: -r["time"]), logs=logs)

    def metrics(self, n, h):
        now = dt.datetime.now(dt.timezone.utc)
        queries = []
        for key, metric, stat in [
            ("invocations", "Invocations", "Sum"),
            ("errors", "Errors", "Sum"),
            ("duration", "Duration", "Average"),
            ("concurrency", "ConcurrentExecutions", "Maximum"),
            ("throttles", "Throttles", "Sum"),
        ]:
            queries.append(
                dict(
                    Id=key,
                    MetricStat=dict(
                        Metric=dict(
                            Namespace="AWS/Lambda",
                            MetricName=metric,
                            Dimensions=[
                                dict(Name="FunctionName", Value=self.prefix + n)
                            ],
                        ),
                        Period=60 if h == 1 else 300,
                        Stat=stat,
                    ),
                )
            )
        data = boto3.client("cloudwatch").get_metric_data(
            MetricDataQueries=queries,
            StartTime=now - dt.timedelta(hours=h),
            EndTime=now,
        )
        points = {}
        for series in data["MetricDataResults"]:
            for t, v in zip(series["Timestamps"], series["Values"]):
                points.setdefault(t, dict(time=int(t.timestamp() * 1000)))[
                    series["Id"]
                ] = v
        return [points[t] for t in sorted(points)]
