import asyncio
import json
import logging
import os
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path


def due(db, now):
    stamp = now.isoformat(timespec="seconds")
    with db() as c:
        if not c.execute("select enabled from alarm_settings").fetchone()[0]:
            return []
        items = c.execute("""select a.*,r.next_at from agenda a left join alarms r
            on r.item=a.id and r.slot=a.day||'T'||a.start
            where a.done=0 and a.day!='' and a.day<=? and
            (r.next_at is null or (r.next_at!='' and r.next_at<=?))""",
            (stamp[:10], stamp)).fetchall()
        work = c.execute("""select a.id,a.title,json_extract(i.body,'$.deadline') as day,
            coalesce(json_extract(i.body,'$.deadline_time'),'23:59') as clock,
            json_extract(i.body,'$.reminder_minutes') as offsets,
            w.slot,w.next_at from agenda a join items i on i.id=a.source
            left join deadline_history w on w.item=a.id where a.done=0""").fetchall()
    result = []
    for x in work:
        deadline = datetime.fromisoformat(x["day"]+"T"+x["clock"])
        offsets = json.loads(x["offsets"] or "[4320,1440,60]")
        remaining = (deadline-now).total_seconds()
        lead = min((m for m in offsets if m*60 >= remaining), default=None)
        if lead is None or remaining < 0:
            continue
        slot = deadline.isoformat()+"@"+str(lead)
        next_at = x["next_at"] if x["slot"]==slot else None
        if next_at == "":
            continue
        target = datetime.fromisoformat(next_at) if next_at else deadline-timedelta(minutes=lead)
        if target <= now < target+timedelta(minutes=10):
            result.append(dict(id=x["id"],slot=slot,work=True,start=x["day"]+" "+x["clock"]+" 截止",
                               end="",title="即将截止 · "+x["title"]))
    for x in items:
        slot = x["day"]+"T"+x["start"]
        target = datetime.fromisoformat(x["next_at"] or slot)
        if target <= now < target + timedelta(minutes=10):
            result.append(dict(x,slot=slot))
    return result


def finish(db, x, snooze, now):
    delay = (now+timedelta(minutes=5)).isoformat(timespec="seconds") if snooze else ""
    with db(True) as c:
        table = "deadline_history" if x.get("work") else "alarms"
        if delay and x.get("work"):
            deadline = x["slot"].split("@")[0]
            delay = min(delay,deadline) if now.isoformat()<deadline else ""
        c.execute(f"insert or replace into {table} values(?,?,?)",(x["id"],x["slot"],delay))


def popup(x):
    process = subprocess.run([sys.executable, str(Path(__file__).resolve()),
        x["start"], x["end"], x["title"]], creationflags=subprocess.CREATE_NO_WINDOW)
    if process.returncode not in (0, 5):
        raise RuntimeError("提醒窗口启动失败")
    return process.returncode == 5


def install(app, db):
    with db(True) as c:
        c.execute("create table if not exists alarm_settings(enabled integer)")
        c.execute("insert into alarm_settings select 1 where not exists(select 1 from alarm_settings)")
        c.execute("""create table if not exists work_alarms(item integer primary key
            references agenda(id) on delete cascade,slot text,next_at text)""")
        # Older desktop services may still be running. Retire their one-hour timer.
        if not c.execute("select 1 from sqlite_master where name='deadline_history'").fetchone():
            c.execute("""create table deadline_history(item integer primary key
                references agenda(id) on delete cascade,slot text,next_at text)""")
            c.execute("insert into deadline_history select item,slot||'@60',next_at from work_alarms")
        legacy = """insert or replace into work_alarms(item,slot,next_at)
            select a.id,json_extract(i.body,'$.deadline')||'T'||
            coalesce(json_extract(i.body,'$.deadline_time'),'23:59')||':00',''
            from agenda a join items i on i.id=a.source"""
        c.execute(legacy)
        for event in ('insert','update'):
            c.execute(f"""create trigger if not exists retire_timer_{event} after {event} on agenda
                when new.source is not null begin delete from work_alarms where item=new.id; {legacy} where a.id=new.id; end""")
        c.execute("""create table if not exists alarms(item integer primary key
            references agenda(id) on delete cascade,slot text,next_at text)""")
        c.execute("""create trigger if not exists reset_alarm after update of day,start on agenda
            when new.day!=old.day or new.start!=old.start begin
            delete from alarms where item=old.id; end""")

    @app.get("/reminders")
    def state():
        with db() as c:
            return bool(c.execute("select enabled from alarm_settings").fetchone()[0])

    @app.post("/reminders/{enabled}")
    def setting(enabled: bool):
        with db(True) as c:
            c.execute("update alarm_settings set enabled=?", (enabled,))
        return enabled

    active = set()

    async def alert(x):
        try:
            later = await asyncio.to_thread(popup,x)
            await asyncio.to_thread(finish,db,x,later,datetime.now())
        except Exception:
            logging.exception("提醒窗口失败")
        finally:
            active.discard((x["id"],x["slot"]))

    async def watch():
        while True:
            try:
                for x in await asyncio.to_thread(due,db,datetime.now()):
                    key = x["id"],x["slot"]
                    if key not in active:
                        active.add(key)
                        asyncio.create_task(alert(x))
            except Exception:
                logging.exception("日程提醒失败")
            await asyncio.sleep(5)

    async def start():
        if os.name == "nt":
            app.state.alarm = asyncio.create_task(watch())

    async def stop():
        if hasattr(app.state,"alarm"):
            app.state.alarm.cancel()

    app.router.add_event_handler("startup",start)
    app.router.add_event_handler("shutdown",stop)


def window(start,end,title):
    import tkinter as tk
    import winsound
    root=tk.Tk()
    root.title("日程提醒")
    root.attributes("-topmost",True)
    root.configure(bg="#fafafa",padx=24,pady=20)
    root.resizable(False,False)
    tk.Label(root,text=start+(" – "+end if end else ""),font=("Segoe UI",12),
             bg="#fafafa",fg="#2265ae").pack(anchor="w")
    tk.Label(root,text=title,font=("Microsoft YaHei UI",15,"bold"),wraplength=380,
             justify="left",bg="#fafafa",fg="#191c23").pack(anchor="w",pady=14)
    later=False
    def close(delay=False):
        nonlocal later
        later=delay
        root.destroy()
    for label,delay in [("知道了",False),("5 分钟后提醒",True)]:
        tk.Button(root,text=label,command=lambda d=delay:close(d),relief="flat",
                  font=("Microsoft YaHei UI",10),padx=14,pady=6,
                  bg="#e7edf5" if delay else "#106ed6",fg="black" if delay else "white").pack(side="right",padx=4)
    root.update_idletasks()
    root.geometry(f"+{max(0,root.winfo_screenwidth()-root.winfo_width()-30)}+{max(0,root.winfo_screenheight()-root.winfo_height()-100)}")
    root.after(120000,close)
    winsound.MessageBeep()
    root.mainloop()
    return 5 if later else 0


if __name__=="__main__":
    sys.exit(window(*sys.argv[1:]))
