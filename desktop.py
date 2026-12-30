import os
from pathlib import Path
from uuid import uuid4
from typing import Literal
import httpx
import win32crypt
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, SecretStr


class Key(BaseModel):
    key: SecretStr


class Turn(BaseModel):
    transient: bool = False
    message: str = Field(min_length=1, max_length=16000)
    thread: str = ""
    model: Literal["deepseek-flash", "deepseek-v4-pro"] = "deepseek-flash"


def install(app, db, home, now, fail):
    secret = home / "deepseek.dpapi"
    with db(True) as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY,thread TEXT,question TEXT,answer TEXT,model TEXT,created TEXT);
        CREATE INDEX IF NOT EXISTS chats ON chat(thread,id);
        """)

    @app.get("/ai")
    def state():
        with db() as c:
            rows = c.execute(
                "select thread,substr(question,1,32) title from chat where id in (select min(id) from chat group by thread) order by (select max(id) from chat b where b.thread=chat.thread) desc"
            )
            return {
                "ready": secret.exists() or bool(os.getenv("DEEPSEEK_API_KEY")),
                "threads": [dict(r) for r in rows],
            }

    @app.put("/ai/key")
    def setup(k: Key):
        key = k.key.get_secret_value().strip()
        if (
            not key.isascii()
            or not key.isprintable()
            or not 10 <= len(key) <= 256
            or " " in key
        ):
            fail("请检查 API Key 格式")
        tmp = secret.with_suffix("." + uuid4().hex)
        tmp.write_bytes(
            win32crypt.CryptProtectData(key.encode(), "StudyWindow", None, None, None, 1)
        )
        tmp.replace(secret)
        return {"saved": True}

    @app.delete("/ai/key")
    def clear():
        secret.unlink(missing_ok=True)
        return {"saved": False}

    @app.get("/ai/chats/{thread}")
    def history(thread: str):
        with db() as c:
            return [
                dict(r)
                for r in c.execute(
                    "select * from chat where thread=? order by id", (thread,)
                )
            ]

    @app.delete("/ai/chats/{thread}")
    def remove_chat(thread: str):
        with db(True) as c:
            c.execute("delete from chat where thread=?", (thread,))
        return {"deleted": thread}

    @app.post("/ai/send")
    def send(turn: Turn):
        key = os.getenv("DEEPSEEK_API_KEY")
        if secret.exists():
            try:
                key = win32crypt.CryptUnprotectData(
                    secret.read_bytes(), None, None, None, 1
                )[1].decode()
            except Exception:
                fail("请在设置中重新保存密钥", 409)
        if not key:
            fail("请先配置 DeepSeek API Key", 409)
        previous = history(turn.thread) if turn.thread else []
        if turn.thread and not previous:
            fail("会话不存在", 404)
        messages = [
            dict(
                role="system",
                content="你是学习助手。默认用中文，结合学生的问题讲清原理和例子，英语练习时保留英文原句。不要声称读过未提供的文件。",
            )
        ]
        for r in previous[-8:]:
            messages.extend(
                [
                    dict(role="user", content=r["question"]),
                    dict(role="assistant", content=r["answer"]),
                ]
            )
        messages.append(dict(role="user", content=turn.message))
        try:
            reply = httpx.post(
                "https://api.deepseek.com/chat/completions",
                headers={"Authorization": "Bearer " + key},
                json=dict(model=turn.model, messages=messages, max_tokens=4096),
                timeout=120,
                trust_env=False,
            )
            if reply.status_code != 200:
                fail(
                    {
                        401: "密钥无效",
                        402: "账户余额不足",
                        429: "请求频繁，请稍后重试",
                    }.get(reply.status_code, "服务暂不可用，请稍后重试"),
                    502,
                )
            answer = reply.json()["choices"][0]["message"]["content"].strip()
            if not answer:
                fail("未收到正文，请缩短问题重试", 502)
        except (
            httpx.HTTPError,
            ValueError,
            IndexError,
            AttributeError,
            KeyError,
            TypeError,
        ):
            fail("连接失败或响应异常，请重试", 502)
        if turn.transient:
            return {"answer": answer}
        thread = turn.thread or uuid4().hex
        with db(True) as c:
            if (
                previous
                and not c.execute(
                    "select 1 from chat where thread=? and id=?",
                    (thread, previous[-1]["id"]),
                ).fetchone()
            ):
                fail("会话已删除", 409)
            c.execute(
                "insert into chat(thread,question,answer,model,created) values(?,?,?,?,?)",
                (thread, turn.message, answer, turn.model, now()),
            )
        return {"thread": thread, "answer": answer}

    app.mount(
        "/",
        StaticFiles(directory=Path(__file__).parent / "ui", html=True),
        name="desktop",
    )
