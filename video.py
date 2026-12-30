import re, json, random, html
from uuid import uuid4
from urllib.parse import urlsplit, parse_qs
import httpx
from bank import local, outline


def install(app, m):
    with m.db(True) as c:
        c.execute(
            """create table if not exists video_work(media text references media(id) on delete cascade,part integer,paper text references papers(id) on delete cascade,primary key(media,part))"""
        )

    @app.get("/videos/search")
    def search(q: str):
        if not 1 <= len(q.strip()) <= 100:
            m.fail("请输入关键词")
        try:
            res = httpx.get(
                "https://api.bilibili.com/x/web-interface/search/type",
                params={"search_type": "video", "keyword": q.strip()},
                timeout=8,
                trust_env=False,
            )
            res.raise_for_status()
            data = res.json()
            if data["code"] != 0:
                raise ValueError()
            return [
                dict(
                    bvid=r["bvid"],
                    title=html.unescape(re.sub("<[^>]*>", "", r["title"])),
                    author=r.get("author", ""),
                    duration=r.get("duration", ""),pic=r.get("pic",""),
                )
                for r in data["data"].get("result", [])
                if re.fullmatch("BV[a-zA-Z0-9]{10}", r.get("bvid", ""))
            ][:20]
        except Exception:
            m.fail("B 站搜索暂不可用，请打开下方搜索页选择视频。", 502)


def assign(c, m, key, part):
    material = m.one(c, key)
    course = material["parent"]
    old = c.execute(
        "select paper from video_work join papers on paper=papers.id where media=? and part=? and course=?",
        (key, part, course),
    ).fetchone()
    if old:
        return old[0]
    pages = json.loads(
        c.execute("select pages from media where id=?", (key,)).fetchone()[0]
    )
    chapter = material.get("chapter", "")
    topic = material.get("topic", "")
    pool = [
        json.loads(r[0])
        for r in c.execute("select body from exercises where course=?", (course,))
    ]
    if not topic:
        title = (
            (
                material["title"]
                + " "
                + (pages[part - 1]["title"] if 0 < part <= len(pages) else "")
            )
            .casefold()
            .replace(" ", "")
        )
        candidates = {(x["chapter"], x["topic"]) for x in pool}
        candidates.update(
            (k, t) for k, ts in outline(m.one(c, course)["title"]).items() for t in ts
        )
        hits = [
            (k, t)
            for k, t in candidates
            if len(t) >= 2
            and t != "待分类"
            and t.casefold().replace(" ", "") in title
            and (not chapter or k == chapter)
        ]
        if len(hits) != 1:
            return None
        chapter, topic = hits[0]
    pool = [x for x in pool if x["chapter"] == chapter and x["topic"] == topic]
    paper = uuid4().hex
    questions = (
        random.sample(pool, min(5, len(pool))) if pool else local(topic, paper)[:5]
    )
    if not questions:
        return None
    c.execute(
        "insert into papers values(?,?,?,?,?,null,?,?)",
        (
            paper,
            course,
            chapter,
            topic,
            json.dumps(questions),
            m.now(),
            "视频随堂练习 · 第%d集 · " % part + material["title"],
        ),
    )
    c.execute("insert or replace into video_work values(?,?,?)", (key, part, paper))
    return paper
