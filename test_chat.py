import os, tempfile, unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from fastapi import FastAPI
from pathlib import Path
import main, desktop


class Chat(unittest.TestCase):
    def test_flow(self):
        with (
            tempfile.TemporaryDirectory() as td,
            patch.object(main, "DB", Path(td) / "test.db"),
            patch.dict(os.environ, DEEPSEEK_API_KEY=""),
            patch.object(desktop.httpx, "post") as mock,
        ):
            app = FastAPI()
            desktop.install(app, main.db, Path(td), main.now, main.fail)
            client = TestClient(app)
            assert client.post("/ai/send", json={"message": "test"}).status_code == 409
            key = "sk-only-an-isolated-test"
            assert client.put("/ai/key", json={"key": key}).is_success
            assert key.encode() not in (Path(td) / "deepseek.dpapi").read_bytes()
            mock.return_value.status_code = 200
            mock.return_value.json.return_value = {
                "choices": [{"message": {"content": "示例"}}]
            }
            t = client.post("/ai/send", json={"message": "hello"}).json()["thread"]
            assert client.post(
                "/ai/send", json={"message": "again", "thread": t}
            ).is_success
            assert len(mock.call_args.kwargs["json"]["messages"]) == 4
            assert len(client.get("/ai/chats/" + t).json()) == 2
            assert client.get("/ai").json()["threads"][0]["title"] == "hello"
            assert client.delete("/ai/chats/" + t).is_success
            assert client.delete("/ai/key").is_success
            assert client.get("/ai").json() == dict(ready=False, threads=[])


if __name__ == "__main__":
    unittest.main()
