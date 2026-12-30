"""single-user local learning API."""

import json
import os
import sqlite3
import tempfile
from collections import defaultdict
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import quote
from uuid import uuid4

from fastapi import Body, FastAPI, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from starlette.middleware.trustedhost import TrustedHostMiddleware

from attachments import LIMIT, index

HOME = Path(os.getenv("STUDY_HOME") or Path(__file__).parent / "data")
HOME.mkdir(parents=True, exist_ok=True)
DB = HOME / "study.db"
app = FastAPI(title="学习平台", version="1.10", docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
)


@app.middleware("http")
async def local(request, call_next):
    origin = request.headers.get("origin")
    if origin and origin != "http://" + request.headers.get("host", ""):
        return Response(status_code=403)
    return await call_next(request)


def now():
    return datetime.now().astimezone().isoformat(timespec="microseconds")


@contextmanager
def db(write=False):
    c = sqlite3.connect(DB, timeout=15)
    c.row_factory = sqlite3.Row
    try:
        c.execute("pragma foreign_keys=on")
        c.execute("begin immediate" if write else "begin")
        yield c
        c.commit()
    finally:
        c.close()


with db(True) as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS items(
      id TEXT PRIMARY KEY, parent TEXT REFERENCES items(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, body TEXT NOT NULL, created TEXT, updated TEXT,
      due TEXT, gap INTEGER DEFAULT 0, streak INTEGER DEFAULT 0, score REAL);
    CREATE INDEX IF NOT EXISTS lineage ON items(parent);
    CREATE TABLE IF NOT EXISTS files(
      id TEXT PRIMARY KEY, owner TEXT REFERENCES items(id) ON DELETE CASCADE,
      name TEXT, content TEXT, created TEXT, data BLOB);
    CREATE INDEX IF NOT EXISTS attachments ON files(owner);
    CREATE TABLE IF NOT EXISTS reviews(
      id TEXT PRIMARY KEY, owner TEXT REFERENCES items(id) ON DELETE CASCADE,
      grade INTEGER, notes TEXT, seconds INTEGER, created TEXT, due TEXT);
    CREATE INDEX IF NOT EXISTS attempts ON reviews(owner);
    CREATE TABLE IF NOT EXISTS versions(
      owner TEXT REFERENCES items(id) ON DELETE CASCADE,
      updated TEXT, parent TEXT, body TEXT, PRIMARY KEY(owner,updated));
    """)

Text = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]


class Base(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Common(Base):
    title: Text
    notes: str = ""
    tags: list[Text] = Field(default_factory=list, max_length=50)
    chapter: str = ""
    archived: bool = False


class Course(Common):
    kind: Literal["course"]
    semester: str = ""
    exam: date | None = None


class Material(Common):
    kind: Literal["material"]
    category: str = "课件"
    topic: str = ""
    url: str = ""


class Card(Common):
    kind: Literal["mistake", "card"]
    topic: Text
    question: str = ""
    answer: str = ""
    cause: str = ""
    source: str = ""
    solution: str = ""


class Lab(Common):
    kind: Literal["lab"]
    objective: str = ""
    procedure: str = ""
    conclusion: str = ""
    status: Literal["planned", "active", "done"] = "planned"
    deadline: date | None = None
    deadline_time: str = Field(default="23:59", pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
    reminder_minutes: list[Annotated[int, Field(ge=1, le=525600)]] = Field(default_factory=lambda: [4320,1440,60], max_length=30)
    work_type: Literal["实验","作业"] = "实验"


class Run(Common):
    kind: Literal["run"]
    command: str = ""
    code: str = ""
    parameters: dict[Text, str | int | float | bool | None] = {}
    metrics: dict[Text, float] = {}
    log: str = ""
    issue: str = ""
    solution: str = ""


Item = Annotated[Course | Material | Card | Lab | Run, Field(discriminator="kind")]


class Attempt(Base):
    grade: int = Field(
        ge=0, le=3, description="0 错误，1 猜对或看答案，2 独立正确，3 熟练"
    )
    seconds: int = Field(default=0, ge=0, le=86400)
    notes: str = ""


def fail(message, status=422):
    raise HTTPException(status, message)


def one(c, key):
    r = c.execute("select * from items where id=?", (key,)).fetchone()
    if not r:
        fail("记录不存在", 404)
    return unpack(r)


def unpack(r):
    x = dict(r)
    x.update(json.loads(x.pop("body")))
    # Normalize the legacy English deck tag without rewriting stored records.
    if "tags" in x:
        x["tags"] = ["英语研习" if t == "\u62fe\u77e5英语" else t for t in x["tags"]]
    return x


def check(c, item, parent):
    if item.kind == "course":
        if parent:
            fail("课程不需要上级")
    elif not parent or one(c, parent)["kind"] != (
        "lab" if item.kind == "run" else "course"
    ):
        fail("运行记录须归入实验，其他条目须归入课程")


def create(c, item, parent):
    check(c, item, parent)
    key = uuid4().hex
    stamp = now()
    due = stamp if isinstance(item, Card) else None
    c.execute(
        "insert into items(id,parent,kind,body,created,updated,due) values(?,?,?,?,?,?,?)",
        (key, parent, item.kind, item.model_dump_json(), stamp, stamp, due),
    )
    return one(c, key)


@app.post("/items", status_code=201)
def add(item: Item, parent: str | None = None):
    with db(True) as c:
        return create(c, item, parent)


@app.put("/items/{key}")
def edit(key: str, item: Item, parent: str | None = None, version: str | None = None):
    with db(True) as c:
        old = one(c, key)
        if old["kind"] != item.kind:
            fail("类型不可改变")
        if version and version != old["updated"]:
            fail("记录已修改，请重新读取", 409)
        parent = parent or old["parent"]
        check(c, item, parent)
        c.execute(
            "insert into versions select id,updated,parent,body from items where id=?",
            (key,),
        )
        c.execute(
            "update items set body=?,parent=?,updated=? where id=?",
            (item.model_dump_json(), parent, now(), key),
        )
        return one(c, key)


@app.get("/items/{key}/versions")
def versions(key: str):
    with db() as c:
        one(c, key)
        return [
            dict(version=r["updated"], parent=r["parent"], item=json.loads(r["body"]))
            for r in c.execute(
                "select * from versions where owner=? order by updated desc", (key,)
            )
        ]


@app.delete("/items/{key}")
def remove(key: str, confirm: bool = False):
    with db(True) as c:
        one(c, key)
        if not confirm:
            fail("将同时删除子记录、附件及复习历史，需 confirm=true", 409)
        c.execute("delete from items where id=?", (key,))
        return {"deleted": key}


@app.get("/items/{key}")
def detail(key: str):
    with db() as c:
        x = one(c, key)
        x["files"] = [
            dict(r)
            for r in c.execute(
                "select id,name,created,length(data) bytes,content from files where owner=? order by created",
                (key,),
            )
        ]
        x["children"] = [
            unpack(r)
            for r in c.execute(
                "select * from items where parent=? order by created", (key,)
            )
        ]
        x["history"] = [
            dict(r)
            for r in c.execute(
                "select * from reviews where owner=? order by created desc", (key,)
            )
        ]
        return x


def records(c, course=None, archived=False):
    rows = {
        r["id"]: unpack(r)
        for r in c.execute("select * from items order by updated desc")
    }
    for x in rows.values():
        p = x
        hidden = x["archived"]
        while p["parent"]:
            p = rows[p["parent"]]
            hidden |= p["archived"]
        if (not course or p["id"] == course) and (archived or not hidden):
            yield dict(x, course=p["id"])


@app.get("/items")
def find(
    course: str | None = None,
    kind: str = "",
    parent: str = "",
    q: str = "",
    tag: str = "",
    chapter: str = "",
    semester: str = "",
    include_archived: bool = False,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
):
    with db() as c:
        filehits = {}
        if q:
            for r in c.execute("select owner,name,content from files"):
                s = r["name"] + " " + r["content"]
                pos = s.casefold().find(q.casefold())
                if pos >= 0:
                    filehits[r["owner"]] = s[max(0, pos - 35) : pos + 90]
        matches = []
        for x in records(c, course, include_archived):
            if kind and x["kind"] != kind or parent and x["parent"] != parent:
                continue
            if tag and tag not in x["tags"] or chapter and x["chapter"] != chapter:
                continue
            if semester and one(c, x["course"])["semester"] != semester:
                continue
            if (
                q
                and x["id"] not in filehits
                and q.casefold() not in " ".join(map(str, x.values())).casefold()
            ):
                continue
            matches.append(dict(x, snippet=filehits.get(x["id"])))
        return {"total": len(matches), "items": matches[offset : offset + limit]}


@app.get("/compare/{a}/{b}")
def compare(a: str, b: str):
    with db() as c:
        x, y = one(c, a), one(c, b)
        if x["kind"] != "run" or y["kind"] != "run" or x["parent"] != y["parent"]:
            fail("请选择同一实验的两次运行")
        result = {}
        for field in ("parameters", "metrics"):
            l, r = x[field], y[field]
            result[field] = [
                dict(
                    name=k,
                    before=l.get(k),
                    after=r.get(k),
                    delta=r[k] - l[k]
                    if field == "metrics" and k in l and k in r
                    else None,
                )
                for k in sorted(l.keys() | r.keys())
                if field == "metrics" or k not in l or k not in r or l[k] != r[k]
            ]
        return result


@app.post("/items/{key}/reviews")
def review(key: str, attempt: Attempt, version: str):
    with db(True) as c:
        x = one(c, key)
        if not x["due"] or x["archived"] or one(c, x["parent"])["archived"]:
            fail("请选择有效的错题或记忆卡")
        if version != x["updated"]:
            fail("该次复习已提交或内容已修改", 409)
        g = attempt.grade
        gap = min(525600, [10, 60, max(1440, x["gap"] * 2), max(4320, x["gap"] * 3)][g])
        stamp = now()
        due = (datetime.fromisoformat(stamp) + timedelta(minutes=gap)).isoformat()
        if "英语研习" in x["tags"] and g >= 2:
            # First recall is due at the next local calendar day, even for easy cards.
            if x["streak"] == 0:
                gap = 1440
            due = (datetime.fromisoformat(stamp) + timedelta(minutes=gap)).replace(
                hour=0, minute=0, second=0, microsecond=0
            ).isoformat()
        score = round(
            (x["score"] * 0.6 + g / 3 * 40) if x["score"] is not None else g / 3 * 100,
            2,
        )
        c.execute(
            "insert into reviews values(?,?,?,?,?,?,?)",
            (uuid4().hex, key, g, attempt.notes, attempt.seconds, stamp, due),
        )
        c.execute(
            "update items set gap=?,due=?,updated=?,score=?,streak=? where id=?",
            (gap, due, stamp, score, x["streak"] + 1 if g >= 2 else 0, key),
        )
        return one(c, key)


@app.get("/plan")
def plan(course: str | None = None, limit: int = Query(20, ge=1, le=500)):
    with db() as c:
        stamp = now()
        rows = list(records(c, course))
        courses = {x["id"]: x for x in rows if x["kind"] == "course"}
        topics = defaultdict(list)
        due = []
        later = []
        for x in rows:
            if not x["due"] or ("英语研习" in x["tags"] and x["score"] is None and "阅读摘录" not in x["tags"]):
                continue
            topics[x["course"], x["topic"]].append(x["score"])
            if x["due"] > stamp:
                later.append(x["due"])
                continue
            exam = courses[x["course"]]["exam"]
            days = (date.fromisoformat(exam) - date.today()).days if exam else None
            x["urgent"] = days is not None and 0 <= days <= 7
            due.append(x)
        due.sort(
            key=lambda x: (
                not x["urgent"],
                x["score"] if x["score"] is not None else 50,
                x["due"],
            )
        )
        stats = []
        for (cid, name), scores in topics.items():
            seen = [s for s in scores if s is not None]
            stats.append(
                dict(
                    course=cid,
                    topic=name,
                    total=len(scores),
                    reviewed=len(seen),
                    mastery=round(sum(seen) / len(seen), 1) if seen else None,
                )
            )
        active = {x["id"] for x in rows if x["due"]}
        history = [
            dict(r)
            for r in c.execute(
                "select owner,grade,seconds from reviews where substr(created,1,10)=?",
                (stamp[:10],),
            )
            if r["owner"] in active
        ]
        return dict(
            due=len(due),
            next_due=min(later, default=None),
            queue=due[:limit],
            topics=sorted(stats, key=lambda s: s["mastery"] or 0),
            today=len(history),
            seconds=sum(h["seconds"] for h in history),
            correct=sum(h["grade"] >= 2 for h in history),
        )


def attach(c, key, name, data, content):
    fid = uuid4().hex
    c.execute(
        "insert into files values(?,?,?,?,?,?)", (fid, key, name, content, now(), data)
    )
    return dict(
        id=fid, name=name, bytes=len(data), indexed=bool(content), preview=content[:250]
    )


@app.get("/calendar")
def calendar(course: str | None = None, days: int = Query(7, ge=1, le=90)):
    today = date.today()
    dates = {
        str(today + timedelta(days=n)): dict(cards=0, deadlines=[], exams=[])
        for n in range(days)
    }
    with db() as c:
        for x in records(c, course):
            if x["due"]:
                day = max(str(today), x["due"][:10])
                if day in dates:
                    dates[day]["cards"] += 1
            for field, group in (("exam", "exams"), ("deadline", "deadlines")):
                if x.get(field) in dates and x.get("status") != "done":
                    dates[x[field]][group].append({"id": x["id"], "title": x["title"]})
    return dates


@app.post("/items/{key}/files", status_code=201)
def upload(key: str, file: UploadFile):
    with db() as c:
        one(c, key)
    name = Path(file.filename or "file").name
    data = file.file.read(LIMIT + 1)
    if not data or len(data) > LIMIT:
        fail("请上传非空且不超过 64 MiB 的文件", 413)
    content = index(name, data)
    with db(True) as c:
        one(c, key)
        return attach(c, key, name, data, content)


@app.get("/files/{fid}")
def download(fid: str):
    with db() as c:
        r = c.execute("select name,data from files where id=?", (fid,)).fetchone()
        if not r:
            fail("附件不存在", 404)
        return Response(
            r["data"],
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": "attachment; filename*=UTF-8''"
                + quote(r["name"])
            },
        )


@app.put("/files/{fid}/text")
def correct_text(fid: str, content: Annotated[str, Body(max_length=500000)]):
    with db(True) as c:
        if not c.execute(
            "update files set content=? where id=?", (content, fid)
        ).rowcount:
            fail("附件不存在", 404)
        return {"indexed": bool(content)}


@app.delete("/files/{fid}")
def delete_file(fid: str, confirm: bool = False):
    if not confirm:
        fail("删除附件需 confirm=true", 409)
    with db(True) as c:
        if not c.execute("delete from files where id=?", (fid,)).rowcount:
            fail("附件不存在", 404)
        return {"deleted": fid}


@app.get("/backup")
def backup():
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "study.db"
        dest = sqlite3.connect(path)
        try:
            with db() as c:
                c.backup(dest)
        finally:
            dest.close()
        return Response(
            path.read_bytes(),
            media_type="application/octet-stream",
            headers={"Content-Disposition": "attachment; filename=study.db"},
        )


@app.get("/health")
def health():
    with db() as c:
        return {
            "ok": True,
            "courses": c.execute(
                "select count(*) from items where kind='course'"
            ).fetchone()[0],
        }


from desktop import install
import timetable

import agenda
agenda.install(app, db, fail, now)

with db(True) as c:
    c.execute("create table if not exists studio(id text primary key, payload text not null)")

@app.get("/studio")
def studio_state():
    with db() as c:
        return {r["id"]:json.loads(r["payload"]) for r in c.execute("select * from studio")}

@app.put("/studio/{key}")
def studio_write(key: str, payload: dict):
    if not key.startswith(("route-", "session-")) or len(json.dumps(payload)) > 500000:
        fail("学习记录格式或长度不符")
    with db(True) as c:
        c.execute("insert or replace into studio values(?,?)",(key,json.dumps(payload)))
    return True

import reminders
reminders.install(app,db)
timetable.install(app, db)
import collections_api
import study,sys
collections_api.install(app,sys.modules[__name__])
study.install(app,sys.modules[__name__])
install(app, db, HOME, now, fail)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8765)
