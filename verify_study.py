import tempfile, os, sqlite3, json
from uuid import uuid4
from fastapi.testclient import TestClient

with tempfile.TemporaryDirectory() as folder:
    os.environ.update(SHIZHI_HOME=folder, DEEPSEEK_API_KEY="")
    import main

    with TestClient(main.app) as c:
        for i, (course, ch, t) in enumerate(
            [
                ("计算机组成原理", "存储系统", "Cache 地址映射"),
                ("计算机网络", "网络层", "IPv4 子网划分"),
            ]
        ):
            k = c.post(
                "/items", json=dict(kind="course", title=course + uuid4().hex[:5])
            ).json()["id"]
            payload = dict(course=k, chapter=ch, topic=t, count=10)
            assert c.post("/study/quiz", json=dict(payload, ai=True)).status_code == 409
            q = c.post("/study/quiz", json=payload).json()
            assert len(q["questions"]) == 10 and all(
                set(x) == {"question", "options"} for x in q["questions"]
            )
            path = "/study/quiz/" + q["id"]
            with main.db() as db:
                qs = json.loads(
                    db.execute(
                        "select questions from papers where id=?", (q["id"],)
                    ).fetchone()[0]
                )
            import re, ipaddress, math

            for x in qs:
                text = x["question"]
                n = list(map(int, re.findall(r"\d+", text)))
                if i:
                    expected = (
                        ipaddress.ip_network("0.0.0.0/" + str(n[-1])).num_addresses - 2
                    )
                elif "块内偏移" in text:
                    expected = math.log2(n[0])
                elif "直接映射" in text:
                    expected = n[1] % n[0]
                elif "组相联" in text:
                    expected = math.log2(n[1] // n[0])
                else:
                    expected = n[0] - math.log2(n[1] * n[2])
                assert (
                    len(set(x["options"])) == 4
                    and int(x["options"][x["correct"]]) == expected
                )
            print("Checked 10 answers independently")
            ans = [(x["correct"] + int(j % (i + 2) == 0)) % 4 for j, x in enumerate(qs)]
            wrong = {x["question"]: x for a, x in zip(ans, qs) if a != x["correct"]}
            assert c.post(path, json=ans[:-1]).status_code >= 400
            for attempt in [ans, [0] * 10]:
                r = c.post(path, json=attempt).json()
                assert r["answers"] == ans
                with main.db() as db:
                    cards = [
                        main.unpack(x)
                        for x in db.execute(
                            "select * from items where parent=? and kind='mistake'",
                            (k,),
                        )
                    ]
                assert len(cards) == len(wrong) and {
                    x["question"] for x in cards
                } == set(wrong)
                for x in cards:
                    y = wrong[x["question"]]
                    assert (x["chapter"], x["topic"], x["answer"]) == (
                        ch,
                        t,
                        y["options"][y["correct"]],
                    )
            print(t, r["score"], len(cards), "retry +0")
            for g, gap in enumerate([10, 60, 1440, 4320]):
                item = c.post(
                    "/items",
                    params={"parent": k},
                    json=dict(kind="mistake", title="练习" + str(g), topic=t),
                ).json()

                def submit():
                    return c.post(
                        "/items/" + item["id"] + "/reviews",
                        params=dict(version=item["updated"]),
                        json=dict(grade=g, seconds=5),
                    )

                assert submit().json()["gap"] == gap and submit().status_code == 409
            print("10 60 1440 4320 / stale 409")
    print("STUDY_ACCEPTED")
