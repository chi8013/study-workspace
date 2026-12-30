import os, tempfile, sqlite3, io, unittest
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from fastapi.testclient import TestClient

tmp = tempfile.TemporaryDirectory()
os.environ["SHIZHI_HOME"] = tmp.name
import main
from capture import save

client = TestClient(main.app)


def add(kind, parent=None, **kw):
    response = client.post(
        "/items",
        params={"parent": parent} if parent else {},
        json=dict(kind=kind, title="测试" + kind, **kw),
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def picture():
    buf = io.BytesIO()
    im = Image.new("RGB", (600, 120), "white")
    ImageDraw.Draw(im).text(
        (5, 10),
        "复习计划 Study 123",
        font=ImageFont.truetype("msyh.ttc", 42),
        fill="black",
    )
    im.save(buf, "PNG")
    return buf.getvalue()


class Tests(unittest.TestCase):
    def test_versions_and_calendar(self):
        from datetime import date

        day = date.today().isoformat()
        lab = add("lab", self.cid, deadline=day)
        old = client.get("/items/" + lab).json()
        params = {"version": old["updated"]}
        change = dict(kind="lab", title="新实验", deadline=day)
        assert client.put("/items/" + lab, params=params, json=change).is_success
        assert (
            client.put("/items/" + lab, params=params, json=change).status_code == 409
        )
        assert (
            client.get(f"/items/{lab}/versions").json()[0]["item"]["title"]
            == old["title"]
        )
        add("card", self.cid, topic="树")
        today = client.get("/calendar", params={"course": self.cid}).json()[day]
        assert today["cards"] == 1 and today["deadlines"][0]["id"] == lab

    def setUp(self):
        self.cid = add("course", semester="大二")

    def test_material(self):
        k = add("material", self.cid, chapter="第一章", tags=["课件"])
        data = "神经网络".encode("gbk")
        f = client.post(f"/items/{k}/files", files={"file": ("a.txt", data)}).json()
        assert (
            client.get(
                "/items",
                params=dict(semester="大二", chapter="第一章", q="神经", tag="课件"),
            ).json()["total"]
            == 1
        )
        assert client.get("/files/" + f["id"]).content == data
        assert client.delete("/items/" + self.cid).status_code == 409
        assert client.delete("/items/" + self.cid + "?confirm=true").is_success
        assert client.get("/files/" + f["id"]).status_code == 404

    def test_lab(self):
        lab = add("lab", self.cid)
        a, b = [
            add("run", lab, parameters={"conf": v}, metrics={"boxes": n})
            for v, n in [(0.25, 560), (0.5, 365)]
        ]
        assert client.get(f"/compare/{a}/{b}").json()["metrics"][0]["delta"] == -195
        assert client.get(f"/items/{lab}").json()["children"][1]["id"] == b
        assert (
            client.post(
                "/items",
                params={"parent": self.cid},
                json={"kind": "run", "title": "错误"},
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/items",
                params={"parent": self.cid},
                json={"kind": "run", "title": "错误"},
                headers={"origin": "https://example.org"},
            ).status_code
            == 403
        )

    def test_review(self):
        k = add("mistake", self.cid, topic="梯度")
        plan = lambda: client.get("/plan", params={"course": self.cid}).json()
        assert plan()["due"] == 1 and plan()["topics"][0]["mastery"] is None
        for g, gap in [(0, 10), (1, 60), (2, 1440), (3, 4320)]:
            version = client.get("/items/" + k).json()["updated"]
            submit = lambda: client.post(
                f"/items/{k}/reviews",
                params={"version": version},
                json={"grade": g, "seconds": 5},
            )
            assert submit().json()["gap"] == gap
            assert submit().status_code == 409
        assert plan()["due"] == 0 and plan()["seconds"] == 20
        assert client.put(
            "/items/" + self.cid,
            json=dict(kind="course", title="已结束", archived=True),
        ).is_success
        assert not plan()["topics"]

    def test_capture(self):
        data = picture()
        k = save(data)["id"]
        assert "123" in client.get("/items/" + k).json()["question"]
        lab = add("lab", self.cid)
        save(data, target=lab)
        assert len(client.get("/items/" + lab).json()["files"]) == 1
        f = client.post(
            f"/items/{lab}/files", files={"file": ("截图.png", data)}
        ).json()
        assert "123" in f["preview"], f
        assert (
            client.get("/items", params={"q": "复习计划", "course": self.cid}).json()[
                "total"
            ]
            == 1
        )
        assert client.put("/files/" + f["id"] + "/text", json="修改").is_success

    def test_backup(self):
        k = add("card", self.cid, topic="复习")
        v = client.get("/items/" + k).json()["updated"]
        assert client.post(
            f"/items/{k}/reviews", params={"version": v}, json={"grade": 2}
        ).is_success
        client.post(f"/items/{k}/files", files={"file": ("a.txt", b"notes")})
        p = Path(tmp.name) / "copy.db"
        p.write_bytes(client.get("/backup").content)
        c = sqlite3.connect(p)
        assert c.execute("pragma integrity_check").fetchone()[0] == "ok"
        assert (
            c.execute("select data from files where owner=?", (k,)).fetchone()[0]
            == b"notes"
        )
        assert (
            c.execute("select grade from reviews where owner=?", (k,)).fetchone()[0]
            == 2
        )
        c.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
