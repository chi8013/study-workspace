import tempfile, os, sys, subprocess, time
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
    p = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "main:app",
            "--port",
            "18804",
            "--log-level",
            "warning",
        ],
        env=dict(os.environ, SHIZHI_HOME=d, DEEPSEEK_API_KEY=""),
    )
    try:
        b = pw.chromium.launch(channel="msedge", headless=True)
        a = b.new_page()
        a.on("pageerror", lambda e: print("ERROR", e))
        a.on("response", lambda r: print(r.url, r.status) if r.status >= 400 else None)
        a.set_default_timeout(5000)
        time.sleep(3)
        a.goto("http://127.0.0.1:18804/")
        a.wait_for_selector("nav button")
        a.evaluate("go(1)")
        click = lambda s: a.get_by_text(s, exact=True).first.click()
        click("＋ 添加课程")
        a.fill("dialog input", "电子数据采集与分析通识方法")
        click("添加")
        a.wait_for_selector('.courseGrid')
        a.evaluate("""async()=>{for(const title of ['计算机组成原理','数据库原理','人工智能基础与应用','公司理财'])await api('items',{kind:'course',title});await go(1,activeCourse);for(let i=0;i<2;i++){let id='test'+i;rows.push({kind:'material',parent:activeCourse,id,title:['数据采集的五种方式','大数据技术 · 期末复习笔记'][i],url:'https://www.bilibili.com/video/BV112345678'+i});learning.links.push({id,done:0,total:1,seconds:0,pages:[]})}draw();shelfTab(0)}""")
        a.evaluate("api('agenda',[{title:'练习测试',task:true}])")
        a.evaluate("go(0)")
        a.locator('.todayDone').first.click()
        a.wait_for_function("document.querySelectorAll('#todayStats strong')[1].textContent==='1'")
        click('查看全部 ›')
        click('显示已完成')
        a.locator('#agenda .agcheck').first.click()
        a.wait_for_function("document.querySelectorAll('#todayStats strong')[1].textContent==='0'")
        click('▶　开始专注')
        a.wait_for_selector('#focusTime')
        click('笔记')
        a.fill('.sideTools textarea:first-of-type','测试')
        click('答疑')
        click('笔记')
        assert a.input_value('.sideTools textarea')=='测试'
        click('结束并记录')
        a.wait_for_selector('#studio article')
        print('PASS')
    finally:
        p.terminate()
        p.wait()
