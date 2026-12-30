import csv, io, json, re, zipfile, random
from pathlib import Path
from uuid import uuid4
import httpx, openpyxl
from fastapi import UploadFile, Form, HTTPException
from study import Question


def parse(name, b):
    ext = Path(name).suffix.lower()
    if ext == ".xlsx":
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            if sum(i.file_size for i in z.infolist()) > 30000000:
                raise ValueError()
        book = openpyxl.load_workbook(io.BytesIO(b), read_only=True, data_only=True)
        try:
            for ws in book:
                if (ws.max_column or 0) > 80 or (ws.max_row or 0) > 20001:
                    raise ValueError()
                it = ws.iter_rows(values_only=True, max_col=80)
                heads = next(it, ())
                for i, r in enumerate(it, 2):
                    if any(r):
                        yield f"{ws.title} {i}", dict(zip(heads, r))
        finally:
            book.close()
        return
    try:
        s = b.decode("utf-8-sig")
    except UnicodeDecodeError:
        s = b.decode("gb18030")
    if ext in (".json", ".jsonl"):
        a = (
            json.loads(s)
            if ext == ".json"
            else [json.loads(l) for l in s.splitlines() if l.strip()]
        )
        if isinstance(a, dict):
            a = next(
                (a[k] for k in ("questions", "words", "data", "items") if k in a),
                [{"word": k, "translation": v} for k, v in a.items()],
            )
        if not isinstance(a, list):
            raise ValueError()
        yield from enumerate(a, 1)
    elif ext in (".csv", ".tsv", ".txt"):
        sep = "\t" if "\t" in s.splitlines()[0] else ","
        it = csv.reader(io.StringIO(s), delimiter=sep)
        heads = next(it)
        if ext == ".txt" and heads[0].lower().strip() not in (
            "word",
            "question",
            "单词",
            "题目",
            "英文",
            "章节",
            "题干",
            "english",
            "text",
            "chapter",
        ):
            for i, r in enumerate([heads, *it], 1):
                if not r:
                    continue
                if len(r) == 1:
                    r = re.split(r"\s+(?=[\u4e00-\u9fff])", r[0], 1)
                yield i, dict(zip(["word", "translation", "example"], r))
        else:
            for i, r in enumerate(it, 2):
                if r:
                    yield i, dict(zip(heads, r))
    else:
        raise ValueError()


def convert(row, mode):
    d = {
        str(k).strip().lower(): v
        for k, v in row.items()
        if v != None and str(v).strip()
    }

    def val(names, default=""):
        return next((str(d[k]).strip() for k in names.split() if k in d), default)

    if mode != "题库":
        en = val(
            "英文 英语 单词 短语 名句 作文 原文 word headword english phrase sentence text en content"
        )
        cn = val(
            "中文 释义 翻译 含义 标题 meaning translation translations chinese zh cn definition"
        )
        for field in ("translations", "translation", "trans"):
            if isinstance(d.get(field), list):
                cn = "；".join(
                    str(
                        t.get("translation")
                        or t.get("tranCn")
                        or t.get("meaning")
                        or ""
                    )
                    if isinstance(t, dict)
                    else str(t)
                    for t in d[field]
                ).strip("； ")
                break
        if not en or not cn or len(en) > 20000 or len(cn) > 4000:
            raise ValueError()
        return dict(
            question=en, answer=cn, topic=mode, notes=val("例句 example notes", cn)
        )
    opts = d.get("options", d.get("选项"))
    if isinstance(opts, dict):
        opts = [opts.get(k, "") for k in "ABCD"]
    if not isinstance(opts, list):
        opts = [val(k + " 选项" + k + " option_" + k + " option" + k) for k in "abcd"]
    opts = [str(o).strip() for o in opts]
    if "correct" in d and type(d["correct"]) == int:
        index = d["correct"]
    else:
        ans = val("答案 正确答案 answer correct key")
        index = (
            "ABCD".index(ans.upper())
            if re.fullmatch("[A-Da-d]", ans)
            else opts.index(ans)
        )
    q = Question(
        question=val("题目 题干 问题 question stem title"),
        options=opts,
        correct=index,
        explanation=val("解析 答案解析 explanation analysis", "原题库未附解析"),
    ).model_dump()
    return dict(
        q,
        chapter=val("章节 chapter 单元", "待分类")[:150],
        topic=val("知识点 考点 topic category", "待分类")[:150],
    )


def install(app, m):
    with m.db(True) as c:
        c.execute(
            "create table if not exists exercises(course text references items(id) on delete cascade,stem text,body text,primary key(course,stem))"
        )

    @app.get("/banks/search")
    def search(q: str):
        try:
            res = httpx.get(
                "https://api.github.com/search/repositories",
                params={"q": q.strip()[:100], "per_page": 8},
                headers={"User-Agent": "StudyWindow"},
                timeout=8,
                trust_env=False,
            )
            res.raise_for_status()
            return [
                dict(
                    name=r["full_name"],
                    url=r["html_url"],
                    description=r["description"],
                    license=(r.get("license") or {}).get("spdx_id"),
                )
                for r in res.json()["items"]
            ]
        except Exception:
            m.fail("GitHub 暂不可用，可直接使用网页搜索或导入文件", 502)

    @app.post("/banks/import")
    def load(
        file: UploadFile,
        mode: str = Form(),
        course: str = Form(""),
        commit: bool = Form(False),
    ):
        if mode not in ["题库", "单词", "短语", "名句", "作文"]:
            m.fail("类型错误")
        data = file.file.read(8000001)
        if len(data) > 8000000:
            m.fail("请分成 8 MB 以内的小文件")
        valid = []
        errors = []
        try:
            for i, (line, r) in enumerate(parse(file.filename, data)):
                if i >= 20000:
                    raise ValueError()
                try:
                    valid.append(dict(convert(r, mode), source=file.filename[:180]))
                except (ValueError, TypeError, AttributeError):
                    errors.append(line)
        except Exception:
            m.fail("无法读取文件，请检查格式、编码或拆分为每份两万行以内")
        with m.db(commit) as c:
            if mode == "题库":
                if m.one(c, course)["kind"] != "course":
                    m.fail("请先选课程")
                known = {
                    r[0]
                    for r in c.execute(
                        "select stem from exercises where course=?", (course,)
                    )
                }
            else:
                cards = list(m.records(c))
                course = next(
                    (
                        r["id"]
                        for r in cards
                        if r["kind"] == "course" and "英语研习" in r["tags"]
                    ),
                    None,
                )
                known = {
                    r["question"].casefold()
                    for r in cards
                    if r["parent"] == course
                    and r["kind"] == "card"
                    and r["topic"] == mode
                }
                if valid and commit and not course:
                    course = m.create(
                        c,
                        m.Course(kind="course", title="英语研习", tags=["英语研习"]),
                        None,
                    )["id"]
            new = []
            for x in valid:
                stem = x["question"].casefold()
                if stem in known:
                    continue
                known.add(stem)
                new.append(x)
                if commit:
                    if mode == "题库":
                        c.execute(
                            "insert into exercises values(?,?,?)",
                            (course, stem, json.dumps(x, ensure_ascii=False)),
                        )
                    else:
                        m.create(
                            c,
                            m.Card(
                                **x,
                                kind="card",
                                title=x["question"][:150],
                                tags=["英语研习"],
                            ),
                            course,
                        )
            return dict(
                count=len(new),
                duplicates=len(valid) - len(new),
                invalid=len(errors),
                errors=errors[:15],
                sample=new[:3],
            )

    @app.post("/banks/practice")
    def practice(course: str, chapter: str = "", topic: str = ""):
        with m.db(True) as c:
            pool = [
                json.loads(r[0])
                for r in c.execute(
                    "select body from exercises where course=?", (course,)
                )
            ]
            pool = [
                q
                for q in pool
                if not chapter or (q["chapter"] == chapter and q["topic"] == topic)
            ]
            if not pool:
                m.fail("没有可用题目")
            qs = random.sample(pool, min(10, len(pool)))
            key = uuid4().hex
            c.execute(
                "insert into papers values(?,?,?,?,?,null,?,?)",
                (
                    key,
                    course,
                    chapter or "综合练习",
                    topic or "随机抽题",
                    json.dumps(qs),
                    m.now(),
                    "导入题库",
                ),
            )
            return dict(id=key)
