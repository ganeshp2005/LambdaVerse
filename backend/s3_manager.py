import uuid


class Storage:
    def notification(self, n, enabled):
        entries = self.s3.get_bucket_notification_configuration(Bucket=self.bucket).get(
            "LambdaFunctionConfigurations", []
        )
        entries = [e for e in entries if e["Id"] != n]
        if enabled:
            self.allow(n, "s3", "arn:aws:s3:::" + self.bucket)
            entries.append(
                dict(
                    Id=n,
                    LambdaFunctionArn=self.arn(n),
                    Events=["s3:ObjectCreated:*"],
                    Filter={
                        "Key": {
                            "FilterRules": [
                                {"Name": "prefix", "Value": "uploads/" + n + "/"}
                            ]
                        }
                    },
                )
            )
        self.s3.put_bucket_notification_configuration(
            Bucket=self.bucket,
            NotificationConfiguration={"LambdaFunctionConfigurations": entries},
        )

    def upload(self, n, f, raw):
        key = f"uploads/{n}/{uuid.uuid4()}/{f}"
        self.s3.put_object(Bucket=self.bucket, Key=key, Body=raw)
        return dict(pending=True, key=key, size=len(raw))
