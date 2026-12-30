import io, re, csv, json, zipfile
from datetime import date, timedelta
from pathlib import Path
from fastapi import UploadFile, HTTPException
from pydantic import BaseModel, Field, model_validator

DAYS = "日一二三四五六"
PERIODS = "一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六".split()


class Lesson(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    day: int = Field(ge=0, le=6)
    start: int = Field(ge=1, le=16)
    end: int = Field(ge=1, le=16)
    weeks: list[int] = Field(min_length=1, max_length=53)
    teacher: str = ""
    room: str = ""
    code: str = ""

    @model_validator(mode="after")
    def validate_range(self):
        if self.start > self.end or min(self.weeks) < 1 or max(self.weeks) > 53:
            raise ValueError("节次或周次超出范围")
        self.weeks = sorted(set(self.weeks))
        return self


class Term(BaseModel):
    name: str = Field(min_length=1, max_length=90)
    first: date
    lessons: list[Lesson] = Field(max_length=3000)
    revision: int = 0


def weeks(s):
    out = set()
    s = re.sub(r"[\s第周()（）]", "", s).replace("至", "-")
    for part in re.split("[,，、;；]", s):
        a, b, odd = re.fullmatch(r"(\d+)(?:[-~—–～](\d+))?([单双]?)", part).groups()
        if not 1 <= int(a) <= int(b or a) <= 53:
            raise ValueError("周次")
        out.update(
            i
            for i in range(int(a), int(b or a) + 1)
            if not odd or i % 2 == (odd == "单")
        )
    return sorted(out)


def daynum(s):
    s = re.sub("星期|周|礼拜", "", s).replace("天", "日")
    return (
        DAYS.index(s)
        if s and s in DAYS
        else int(s) % 7
        if re.fullmatch("[0-7]", s)
        else None
    )


def sheets(filename, data):
    ext = Path(filename).suffix.lower()
    if ext in (".xlsx", ".docx"):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if sum(i.file_size for i in z.infolist()) > 32000000:
                raise ValueError("解压后过大")
    if ext == ".xlsx":
        import openpyxl

        for sh in openpyxl.load_workbook(io.BytesIO(data), data_only=True):
            if sh.max_column * sh.max_row > 150000:
                raise ValueError("表格范围过大")
            yield (
                list(sh.values),
                {
                    (m.min_row - 1, m.min_col - 1): m.max_row - m.min_row + 1
                    for m in sh.merged_cells.ranges
                },
                "",
            )
    elif ext == ".xls":
        import xlrd

        for sh in xlrd.open_workbook(file_contents=data, formatting_info=True).sheets():
            yield (
                [sh.row_values(i) for i in range(sh.nrows)],
                {(a, c): b - a for a, b, c, d in sh.merged_cells},
                "",
            )
    elif ext == ".docx":
        import docx

        d = docx.Document(io.BytesIO(data))
        for table in d.tables:
            grid = [r.cells for r in table.rows]
            seen = {}
            span = {}
            rows = []
            for i, r in enumerate(grid):
                row = []
                for j, cell in enumerate(r):
                    key = cell._tc
                    if key in seen:
                        pos = seen[key]
                        span[pos] = i - pos[0] + 1
                        row.append("")
                    else:
                        seen[key] = (i, j)
                        row.append(cell.text)
                rows.append(row)
            yield rows, span, " ".join(x.text for x in d.paragraphs)
    elif ext in (".csv", ".tsv"):
        try:
            text = data.decode("utf-8-sig")
        except UnicodeError:
            text = data.decode("gb18030")
        yield (
            list(
                csv.reader(io.StringIO(text), delimiter="\t" if ext == ".tsv" else ",")
            ),
            {},
            "",
        )
    else:
        raise ValueError("不支持的格式")


def parse(filename, data):
    result = []
    warn = []
    terms = set()
    for grid, span, extra in sheets(filename, data):
        rows = [
            [
                str(
                    int(x)
                    if isinstance(x, float) and x.is_integer()
                    else x
                    if x != None
                    else ""
                ).strip()
                for x in row
            ]
            for row in grid
        ]
        terms.update(
            re.findall(
                r"\d{4}[-—]\d{4}学年[春秋夏冬]季学期",
                extra + " " + " ".join(sum(rows[:3], [])),
            )
        )
        days = {}
        cols = {}
        for i, r in enumerate(rows):
            if not any(r):
                continue
            if any(s in ("课程", "课程名", "课程名称") for s in r) and "周次" in r:
                cols = {s: j for j, s in enumerate(r)}
                days = {}
                continue
            header = {
                j: daynum(s)
                for j, s in enumerate(r)
                if re.fullmatch("(星期|周|礼拜)[一二三四五六日天1-7]", s)
            }
            if len(header) >= 2:
                days = header
                cols = {}
                continue
            if cols:

                def get(*names):
                    return next(
                        (r[cols[n]] for n in names if n in cols and cols[n] < len(r)),
                        "",
                    )

                try:
                    times = re.findall(r"\d+", get("节次", "上课节次"))
                    result.append(
                        Lesson(
                            title=get("课程", "课程名", "课程名称"),
                            day=daynum(get("星期", "星期几", "周几")),
                            start=get("开始节", "起始节") or times[0],
                            end=get("结束节") or times[-1],
                            weeks=weeks(get("周次")),
                            teacher=get("教师", "老师", "任课教师"),
                            room=get("教室", "地点", "上课地点"),
                        )
                    )
                except Exception:
                    warn.append(f"第 {i + 1} 行无法识别")
                continue
            if not days:
                continue
            labels = " ".join(r[: min(days)])
            nums = re.findall(r"第?(\d+|[一二三四五六七八九十]+)节?", labels)
            if not nums:
                continue

            def number(v):
                return int(v) if v.isdigit() else PERIODS.index(v) + 1

            start = number(nums[0])
            for j, day in days.items():
                if j >= len(r) or not r[j]:
                    continue
                end = max(number(nums[-1]), start + span.get((i, j), 1) - 1)
                title = code = prev = ""
                count = 0
                for line in map(str.strip, r[j].splitlines()):
                    if not line:
                        continue
                    match = re.fullmatch(r"(.+?)\s+([A-Z]\d{5,})", line)
                    if match:
                        title, code = match.groups()
                    elif line.startswith("[实]"):
                        title, code = line, ""
                    elif re.match(r"^第?\d+.*?周", line):
                        try:
                            w, info = line.split(maxsplit=1)
                            fields = info.split(maxsplit=1)
                            room = (
                                re.split(r"\s+\S+\(\d+\)", fields[1])[0]
                                if len(fields) > 1
                                else ""
                            )
                            result.append(
                                Lesson(
                                    title=title or prev,
                                    code=code,
                                    start=start,
                                    end=end,
                                    day=day,
                                    weeks=weeks(w),
                                    teacher=fields[0],
                                    room=room,
                                )
                            )
                            count += 1
                        except Exception:
                            warn.append(f"第 {i + 1} 行周{DAYS[day]}：{line[:28]}")
                    elif "考查 /" in line or "考试 /" in line:
                        title = code = ""
                    prev = line
                if not count:
                    warn.append(f"第 {i + 1} 行周{DAYS[day]}未匹配课程")
    return result, warn, terms


def merge(items):
    grouped = {}
    for x in items:
        key = (x.title, x.day, x.start, x.end, x.teacher, x.room)
        if key in grouped:
            grouped[key].weeks = sorted(set(grouped[key].weeks + x.weeks))
        else:
            grouped[key] = x.model_copy(deep=True)
    return list(grouped.values())


def install(app, db):
    with db(True) as c:
        c.execute("create table if not exists terms(name text primary key,body text)")

    @app.get("/terms")
    def read():
        with db() as c:
            return [
                json.loads(r[0])
                for r in c.execute(
                    'select body from terms order by json_extract(body,"$.first") desc'
                )
            ]

    @app.post("/terms/preview")
    def preview(files: list[UploadFile]):
        if len(files) > 20:
            raise HTTPException(400, "一次最多 20 份")
        all_rows = []
        notes = []
        names = set()
        for f in files:
            try:
                data = f.file.read(10000001)
                if len(data) > 10000000:
                    raise ValueError()
                rows, w, terms = parse(f.filename, data)
                names.update(terms)
                all_rows += rows
                notes.append(
                    dict(
                        file=f.filename,
                        count=len(rows),
                        warnings=w or ([] if rows else ["没有识别到课表"]),
                    )
                )
            except Exception:
                notes.append(
                    dict(
                        file=f.filename,
                        count=0,
                        warnings=["请检查文件格式、加密状态和大小（10 MB 以内）"],
                    )
                )
        if len(names) > 1:
            raise HTTPException(422, "发现不同学期，请按学期分批导入")
        return dict(files=notes, name=next(iter(names), ""), lessons=merge(all_rows))

    @app.put("/terms")
    def put(term: Term):
        with db(True) as c:
            old = c.execute(
                "select body from terms where name=?", (term.name,)
            ).fetchone()
            if term.revision != (json.loads(old[0])["revision"] if old else 0):
                raise HTTPException(409, "课表已更改，请刷新")
            term.revision += 1
            term.lessons = merge(term.lessons)
            c.execute(
                "insert or replace into terms values(?,?)",
                (term.name, term.model_dump_json()),
            )
        return term

    @app.delete("/terms")
    def delete(name: str, revision: int):
        with db(True) as c:
            if not c.execute(
                "delete from terms where name=? and json_extract(body,'$.revision')=?",
                (name, revision),
            ).rowcount:
                raise HTTPException(409, "课表已更改，请刷新")
        return {"deleted": True}
