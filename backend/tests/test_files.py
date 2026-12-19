import base64
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import file_cloud
from backend.file_engine import InvalidFile, process
from backend.file_jobs import dispatch, process_job, read, write
from run_project import LocalFiles


def payload(name, raw):
    return json.dumps({"name": name, "data": base64.b64encode(raw).decode()})


class TransformTests(unittest.TestCase):
    def test_csv_quoted_fields_and_deduplication(self):
        data = b'Name,Value\r\n"item, one", 20 \r\n\r\n"item, one",20\n'
        raw, report = process("test.CSV", data)
        self.assertEqual(raw, b'Name,Value\r\n"item, one",20\r\n')
        self.assertEqual(report["stats"]["Duplicates removed"], 1)
        self.assertEqual(report["stats"]["Blank rows removed"], 1)
        self.assertEqual(process("test.csv", data, False)[0].count(b"item"), 2)

    def test_json_precision(self):
        raw, _ = process(
            "data.json", b'{"n":12345678901234567891,"v":[1.2300e+09,true,null]}'
        )
        self.assertIn(b"1.2300e+09", raw)
        self.assertEqual(json.loads(raw)["n"], 12345678901234567891)

    def test_text_and_preview(self):
        raw, report = process("notes.txt", "Café   \r\nCAFÉ\r\n".encode())
        self.assertEqual(raw.decode(), "Café\nCAFÉ\n")
        self.assertEqual(report["stats"]["Unique words"], 1)
        self.assertTrue(process("notes.txt", b"a" * 1000)[1]["truncated"])

    def test_bad_inputs(self):
        for name, data in [
            ("../data.csv", b"x"),
            ("bad.exe", b"x"),
            ("file.txt", b""),
            ("test.txt", b"a\x00b"),
            ("test.txt", b"\xff"),
            ("test.txt", b"z" * 1048577),
            ("test.json", b'{"a":1,"a":2}'),
            ("test.json", b'{"x":NaN}'),
            ("test.csv", b"a,b\n1\n"),
            ("test.csv", b"id,id\n1,2"),
        ]:
            with self.subTest(name=name), self.assertRaises(InvalidFile):
                process(name, data)


class JobTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)
        self.store = LocalFiles(self.path)
        self.addCleanup(self.store.close)

    def test_queue_restart_download_delete(self):
        status, row = dispatch(self.store, "POST", "/jobs", payload("t.txt", b"Test  "))
        self.assertEqual(status, 202)
        self.store.close()
        key = row["id"]
        record = read(self.store, key)
        self.assertEqual(record["state"], "complete")
        record["state"] = "processing"
        write(self.store, record)
        resumed = LocalFiles(self.path)
        resumed.close()
        url = "/jobs/" + key
        self.assertEqual(dispatch(resumed, "GET", url + "/file"), (200, b"Test\n"))
        self.assertNotIn("before", dispatch(resumed, "GET", "/jobs")[1][0])
        self.assertEqual(dispatch(resumed, "DELETE", url, "{}")[0], 400)
        self.assertEqual(
            dispatch(resumed, "DELETE", url, json.dumps({"confirm": key}))[0], 200
        )
        self.assertFalse(any(p.is_file() for p in self.path.rglob("*")))
        self.assertEqual(dispatch(resumed, "GET", url)[0], 404)

    def test_failure_no_output(self):
        _, row = dispatch(
            self.store, "POST", "/jobs", payload("broken.json", b'{"oops"}')
        )
        self.store.close()
        self.assertEqual(read(self.store, row["id"])["state"], "failed")
        self.assertEqual(
            dispatch(self.store, "GET", "/jobs/" + row["id"] + "/file")[0], 409
        )

    def test_aws_authorization_and_notification(self):
        event = {
            "requestContext": {"http": {"method": "POST"}},
            "rawPath": "/jobs",
            "body": payload("sample.txt", b"data  "),
        }
        store = self.store
        store.mode = "AWS"
        store.bucket = "project"
        store.notify = lambda key: None
        with patch.dict(os.environ, OWNER="owner"), patch.object(
            file_cloud, "S3Files", return_value=store
        ):
            self.assertEqual(file_cloud.handler(event, None)["statusCode"], 403)
            event["requestContext"]["authorizer"] = {
                "jwt": {"claims": {"sub": "owner"}}
            }
            result = file_cloud.handler(event, None)
            key = json.loads(result["body"])["id"]
            obj = {
                "bucket": {"name": "different"},
                "object": {"key": "incoming%2F" + key},
            }
            notice = {"Records": [{"eventSource": "aws:s3", "s3": obj}]}
            file_cloud.worker(notice, None)
            self.assertEqual(read(store, key)["state"], "queued")
            obj["bucket"]["name"] = "project"
            file_cloud.worker(notice, None)
            original = read(store, key)
            file_cloud.worker(notice, None)
            self.assertEqual(read(store, key), original)
            event["requestContext"]["http"]["method"] = "GET"
            event["rawPath"] = "/jobs/" + key + "/file"
            reply = file_cloud.handler(event, None)
            self.assertTrue(reply["isBase64Encoded"])
            self.assertEqual(base64.b64decode(reply["body"]), b"data\n")
