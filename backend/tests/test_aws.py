import unittest
import io
import zipfile
import sys
import types
from contextlib import redirect_stdout
from unittest.mock import MagicMock, patch
from backend.authentication import authorized
from backend.validators import config


class CloudContract(unittest.TestCase):
    def test_jwt_owner(self):
        with patch.dict("os.environ", OWNER="alice"):
            event = {
                "requestContext": {"authorizer": {"jwt": {"claims": {"sub": "alice"}}}}
            }
            self.assertTrue(authorized(event))
            event["requestContext"]["authorizer"]["jwt"]["claims"]["sub"] = "mallory"
            self.assertFalse(authorized(event))

    def test_worker_package_and_confirmation(self):
        with patch.dict(sys.modules, boto3=MagicMock()):
            from backend.function_manager import AWS
        svc = AWS.__new__(AWS)
        svc.prefix = "lv-test-"
        svc.role = "test-role"
        svc.save = MagicMock()
        svc.fn = MagicMock()
        svc.fn.create_function.return_value = {"FunctionArn": "test-arn"}
        draft = dict(
            name="sample",
            runtime="python3.13",
            architecture="arm64",
            handler="index.main",
            description="",
            timeout=5,
            memory=256,
            template="api_handler",
        )
        svc.db = {"sample": draft}
        draft.update(svc.deploy("sample", config(draft)))
        self.assertEqual(draft["status"], "Pending")
        svc.fn.get_function_configuration.return_value = {"State": "Pending"}
        svc.refresh("sample")
        self.assertEqual(draft["status"], "Pending")
        svc.fn.get_function_configuration.return_value = {
            "State": "Active",
            "LastUpdateStatus": "Successful",
        }
        svc.refresh("sample")
        self.assertEqual(draft["status"], "Active")
        package = svc.fn.create_function.call_args.kwargs["Code"]["ZipFile"]
        with zipfile.ZipFile(io.BytesIO(package)) as archive:
            template = types.ModuleType("index_template")
            exec(archive.read("index_template.py"), vars(template))
            namespace = {}
            with patch.dict(sys.modules, index_template=template):
                exec(archive.read("index.py"), namespace)
        log = io.StringIO()
        with redirect_stdout(log):
            result = namespace["main"](
                {"_source": "api", "payload": {"body": "private-value"}},
                MagicMock(aws_request_id="test"),
            )
        self.assertEqual(result["output"]["body"], "private-value")
        self.assertNotIn("private-value", log.getvalue())
