import os, json, io, zipfile, pathlib, boto3
from .validators import templates, config, check
from . import event_manager
from .monitoring import Monitoring
from .s3_manager import Storage


class AWS(Storage, Monitoring):
    def __init__(self):
        self.bucket = os.environ["BUCKET"]
        self.prefix = os.environ["PREFIX"]
        self.role = os.environ["ROLE"]
        self.s3 = boto3.client("s3")
        self.fn = boto3.client("lambda")
        self.events = boto3.client("events")
        try:
            self.db = json.loads(
                self.s3.get_object(Bucket=self.bucket, Key="state.json")["Body"].read()
            )
        except self.s3.exceptions.NoSuchKey:
            self.db = {}

    def save(self):
        self.s3.put_object(
            Bucket=self.bucket, Key="state.json", Body=json.dumps(self.db).encode()
        )

    def arn(self, n):
        return self.db[n]["arn"]

    def deploy(self, n, c):
        f = self.prefix + n
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.write(pathlib.Path(__file__).with_name("worker.py"), "index.py")
            z.writestr("index_template.py", templates[c["template"]])
        args = dict(FunctionName=f, Architectures=[c["architecture"]])
        if "arn" in self.db[n]:
            res = self.fn.update_function_code(**args, ZipFile=buf.getvalue())
            phase = "code"
        else:
            res = self.fn.create_function(
                **args,
                Code={"ZipFile": buf.getvalue()},
                Role=self.role,
                Tags={"Project": "LambdaVerse"},
                **self.settings(c)
            )
            phase = "configuration"
        return dict(status="Pending", phase=phase, arn=res["FunctionArn"])

    def settings(self, c):
        return dict(
            Description=c["description"],
            Runtime=c["runtime"],
            MemorySize=c["memory"],
            Timeout=c["timeout"],
            Handler=c["handler"],
        )

    def refresh(self, n):
        c = self.db[n]
        if "arn" not in c:
            return
        f = self.prefix + n
        r = self.fn.get_function_configuration(FunctionName=f)
        if r["State"] == "Failed" or r.get("LastUpdateStatus") == "Failed":
            c.update(
                status="Failed",
                reason=r.get("LastUpdateStatusReason") or r.get("StateReason"),
            )
            self.save()
        elif (
            c["status"] == "Pending"
            and r["State"] == "Active"
            and r.get("LastUpdateStatus", "Successful") == "Successful"
        ):
            if c["phase"] == "code":
                self.fn.update_function_configuration(
                    FunctionName=f, **self.settings(c)
                )
                c["phase"] = "configuration"
            else:
                self.fn.put_function_concurrency(
                    FunctionName=f, ReservedConcurrentExecutions=1
                )
                c.update(status="Active", live=config(c))
            self.save()

    def delete(self, n):
        if "arn" not in self.db[n]:
            return
        self.notification(n, False)
        event_manager.remove(self, n)
        try:
            self.fn.delete_function(FunctionName=self.prefix + n)
        except self.fn.exceptions.ResourceNotFoundException:
            pass

    def allow(self, n, service, arn):
        try:
            self.fn.add_permission(
                FunctionName=self.prefix + n,
                StatementId=service,
                Action="lambda:InvokeFunction",
                Principal=service + ".amazonaws.com",
                SourceArn=arn,
                SourceAccount=self.role.split(":")[4],
            )
        except self.fn.exceptions.ResourceConflictException:
            pass

    def trigger(self, n, t, v):
        event_manager.configure(self, n, t, v["enabled"], v.get("rate"))

    def unset(self, n, t):
        if t == "schedule":
            event_manager.remove(self, n)
        elif t == "s3":
            self.notification(n, False)

    def invoke(self, n, source, event):
        r = self.fn.invoke(
            FunctionName=self.prefix + n,
            Payload=json.dumps(dict(_source=source, payload=event)).encode(),
        )
        check("FunctionError" not in r, "Function failed. Inspect CloudWatch logs.")
        return json.loads(r["Payload"].read())
