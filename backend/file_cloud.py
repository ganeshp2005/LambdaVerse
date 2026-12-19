"""HTTP API entry point and S3 notification consumer for LambdaVerse Files."""

import base64
import json
import os
from urllib.parse import unquote_plus

from .authentication import authorized
from .file_jobs import dispatch, process_job


class S3Files:
    mode = "AWS"

    def __init__(self):
        import boto3

        self.bucket = os.environ["BUCKET"]
        self.client = boto3.client("s3")

    def ids(self):
        response = self.client.list_objects_v2(
            Bucket=self.bucket, Prefix="jobs/", MaxKeys=25
        )
        return [
            obj["Key"].removeprefix("jobs/") for obj in response.get("Contents", [])
        ]

    def get(self, key):
        try:
            return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()
        except self.client.exceptions.NoSuchKey:
            raise FileNotFoundError(key) from None

    def put(self, key, content):
        self.client.put_object(Bucket=self.bucket, Key=key, Body=content)

    def remove(self, key):
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def notify(self, key):
        # S3 triggers the worker when an incoming object has been written.
        pass


def handler(event, context):
    if not authorized(event):
        return {"statusCode": 403, "body": '{"error":"Unauthorized"}'}
    body = event.get("body") or ""
    if event.get("isBase64Encoded"):
        body = base64.b64decode(body)
    status, result = dispatch(
        S3Files(), event["requestContext"]["http"]["method"], event["rawPath"], body
    )
    binary = isinstance(result, bytes)
    return {
        "statusCode": status,
        "headers": {
            "content-type": (
                "application/octet-stream" if binary else "application/json"
            ),
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
        },
        "isBase64Encoded": binary,
        "body": base64.b64encode(result).decode() if binary else json.dumps(result),
    }


def worker(event, context):
    store = S3Files()
    for record in event.get("Records", []):
        if record.get("eventSource") != "aws:s3":
            continue
        s3 = record["s3"]
        key = unquote_plus(s3["object"]["key"])
        if s3["bucket"]["name"] == store.bucket and key.startswith("incoming/"):
            process_job(store, key.removeprefix("incoming/"))
