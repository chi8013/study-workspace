from datetime import date
from pydantic import BaseModel, Field


class Entry(BaseModel):
    id: int = 0
    title: str = Field(max_length=200)
    day: str = ""
    start: str = ""
    end: str = ""
    course: str = Field(default="", max_length=100)
    task: bool = True
    done: bool = False
    revision: int = 0


def install(app, db, fail, now):
    with db(True) as c:
        c.execute("""create table if not exists agenda(
            id integer primary key autoincrement, title text, day text,
            start text, end text, course text, task integer, done integer,
            revision integer default 0)""")

        if "source" not in [r["name"] for r in c.execute("pragma table_info(agenda)")]:
            c.execute("alter table agenda add column source text references items(id) on delete cascade")
            c.execute("create unique index agenda_source on agenda(source)")
        if "completed_day" not in [r["name"] for r in c.execute("pragma table_info(agenda)")]:
            c.execute("alter table agenda add column completed_day text")
        c.execute("""create trigger if not exists completion_day after update of done on agenda
            when old.done!=new.done begin
            update agenda set completed_day=case when new.done=1 then date('now','localtime') end
            where id=new.id; end""")
        c.execute("""create trigger if not exists completion_new after insert on agenda
            when new.done=1 begin
            update agenda set completed_day=date('now','localtime') where id=new.id; end""")
        # One checklist entry per assignment. Its study slot is independent of its deadline.
        for event in ("insert","update"):
            c.execute(f"""create trigger if not exists sync_work_{event} after {event} on items
                when new.kind='lab' begin
                delete from agenda where source=new.id and
                    (json_extract(new.body,'$.deadline') is null or json_extract(new.body,'$.archived')=1);
                insert into agenda(source,title,course,task,done,day,start,end)
                select new.id,json_extract(new.body,'$.title'),new.parent,1,
                    json_extract(new.body,'$.status')='done','','',''
                where json_extract(new.body,'$.deadline') is not null and not coalesce(json_extract(new.body,'$.archived'),0)
                on conflict(source) do update set title=excluded.title,course=excluded.course,
                    done=excluded.done,revision=revision+1;
                end""")
        c.execute("""insert or ignore into agenda(source,title,course,task,done,day,start,end)
            select id,json_extract(body,'$.title'),parent,1,json_extract(body,'$.status')='done','','',''
            from items where kind='lab' and json_extract(body,'$.deadline') is not null
            and not coalesce(json_extract(body,'$.archived'),0)""")

    def read(c):
        return [dict(x) for x in c.execute("select * from agenda order by day,start,id")]

    @app.get("/agenda")
    def agenda():
        with db() as c:
            return read(c)

    @app.delete("/agenda/{key}")
    def remove(key: int, revision: int):
        with db(True) as c:
            if not c.execute("delete from agenda where id=? and revision=? and source is null", (key, revision)).rowcount:
                fail("任务已变化，请刷新首页", 409)
            return read(c)

    @app.post("/agenda")
    def save(entries: list[Entry]):
        if not 1 <= len(entries) <= 100:
            fail("请一次保存 1 至 100 项")
        import re
        with db(True) as c:
            for x in entries:
                title = x.title.strip()
                if not title:
                    fail("请填写名称")
                if x.day:
                    try:
                        if date.fromisoformat(x.day).isoformat() != x.day:
                            raise ValueError
                    except ValueError:
                        fail("日期无效")
                    for t in [x.start, x.end or x.start]:
                        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", t):
                            fail("请填写开始时间")
                    if x.end and x.end <= x.start:
                        fail("结束时间需要晚于开始时间")
                elif x.start or x.end or not x.task:
                    fail("请填写日期和开始时间")
                values = title, x.day, x.start, x.end, x.course, x.task, x.done
                if x.id:
                    old = c.execute("select * from agenda where id=?", (x.id,)).fetchone()
                    if old and old["source"]:
                        if (title,x.course,x.task)!=(old["title"],old["course"],True):
                            fail("请在课程中修改实验或作业信息")
                        if x.done != old["done"]:
                            c.execute("insert into versions select id,updated,parent,body from items where id=?", (old["source"],))
                            c.execute("update items set body=json_set(body,'$.status',?),updated=? where id=?",
                                      ("done" if x.done else "active",now(),old["source"]))
                            x.revision += 1
                    if not c.execute("""update agenda set title=?,day=?,start=?,end=?,course=?,
                        task=?,done=?,revision=revision+1 where id=? and revision=?""",
                        (*values, x.id, x.revision)).rowcount:
                        fail("任务已变化，请刷新首页", 409)
                else:
                    c.execute("insert into agenda(title,day,start,end,course,task,done) values(?,?,?,?,?,?,?)", values)
            items = read(c)
            prev = None
            seen = set()
            for x in items:
                if not x["day"]:
                    if x["source"]: continue
                    key = (x["course"], x["title"].casefold())
                    if not x["done"] and key in seen:
                        fail("清单已有同名任务，请直接安排时间")
                    if not x["done"]:
                        seen.add(key)
                    continue
                if prev and prev["day"] == x["day"] and (prev["start"] == x["start"] or prev["end"] > x["start"]):
                    fail(f'时间重叠，请调整「{prev["title"]}」或「{x["title"]}」', 409)
                prev = x
            return items
