import re
from .validators import check


def minutes(expression):
    m = re.fullmatch(
        r"rate\(([1-9][0-9]{0,3}) (minute|hour|day)(s?)\)", str(expression)
    )
    check(
        m and (int(m[1]) == 1) == (not m[3]),
        "Use rate(1 minute), rate(2 hours) or another positive rate up to 9999 units",
    )
    return int(m[1]) * {"minute": 1, "hour": 60, "day": 1440}[m[2]]


def configure(aws, n, t, enabled, expression):
    client = aws.events
    rule = aws.prefix + n
    if t == "schedule":
        arn = client.put_rule(
            Name=rule,
            ScheduleExpression=expression,
            State="ENABLED" if enabled else "DISABLED",
        )["RuleArn"]
        aws.allow(n, "events", arn)
        check(
            not client.put_targets(
                Rule=rule, Targets=[dict(Id="worker", Arn=aws.arn(n))]
            )["FailedEntryCount"],
            "Target registration failed",
        )
    elif t == "s3":
        aws.notification(n, enabled)


def remove(aws, n):
    rule = aws.prefix + n
    try:
        check(
            not aws.events.remove_targets(Rule=rule, Ids=["worker"])["FailedEntryCount"]
        )
        aws.events.delete_rule(Name=rule)
    except aws.events.exceptions.ResourceNotFoundException:
        pass
