"""Desktop bridge: only inspect the selected official embed and public result links."""

from playwright.sync_api import sync_playwright, Error
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import re

SEARCH = r"""() => {
 for(const a of document.querySelectorAll('a[href*="/video/BV"]')){
  if(a.dataset.study || !a.innerText.trim())continue;
  const bv=new URL(a.href).pathname.match(/^\/video\/(BV[a-zA-Z0-9]{10})/);
  if(!bv)continue;
  const title=(a.querySelector('h3')?.innerText||a.closest('h3')?.innerText||a.title||a.innerText).trim()
  if(!title||/^\d+:\d+/.test(title))continue;
  a.dataset.study='1';
  let b=document.createElement('button');b.textContent='＋ 加入课程';
  b.style.cssText='background:#1671dc;color:white;padding:6px 12px;border:0;border-radius:16px;cursor:pointer;position:relative;z-index:5';
  b.onclick=e=>{e.preventDefault();e.stopPropagation();if(e.isTrusted)window.studyChoice=[bv[1],title]};
  a.after(b)
 }
 let x=window.studyChoice;window.studyChoice=null;return x
}"""
READ = """start=>{
 let v=document.querySelector('#bilibili-player video, .bpx-player-video-wrap video')||document.querySelector('video')
 if(!v||v.readyState<1||!Number.isFinite(v.duration)||v.duration<=0)return null
 if(!v.dataset.studyInit){
    v.dataset.studyInit='1'
    if(start>0&&start<v.duration-1)v.currentTime=start
    v.addEventListener('ended',()=>v.dataset.studyEnded='1')
    return null
 }
 if(v.seeking)return null
 return [Math.floor(v.currentTime),v.ended||v.dataset.studyEnded==='1',v.paused]
}"""


def tick(page, url):
    if page.is_closed() or page.url.rstrip("/") != url:
        return
    if not page.evaluate(
        "()=>{window.studyDesktop=true;window.fullBridge=true;return !!document.querySelector('#watchFrame')}"
    ):
        return
    frame = page.frame(name="studyPlayer")
    if not frame:
        return
    u = urlsplit(frame.url)
    if u.scheme != "https" or u.hostname != "player.bilibili.com":
        return
    data = frame.frame_element().evaluate("el=>({...el.dataset})")
    params = parse_qs(u.query)
    if params.get("bvid") != [data["bv"]] or params.get("page") != [data["part"]]:
        return
    state = frame.evaluate(READ, int(data["start"]))
    if state:
        page.evaluate("x=>window.watchTick?.(...x)", [data["session"], *state])


RESULTS = r"""() => {
 let seen=new Map()
 for(let a of document.querySelectorAll('a[href*="/video/BV"]')){
  let m=new URL(a.href).pathname.match(/^\/video\/(BV[a-zA-Z0-9]{10})/), title=(a.querySelector('h3')?.innerText||a.closest('h3')?.innerText||a.title||a.innerText).trim()
  if(!m||!title||/^\d+:\d+/.test(title)||seen.has(m[1]))continue
  if(!a.title&&!a.querySelector('h3')&&!a.closest('h3'))continue
  seen.set(m[1],{bvid:m[1],title:title.slice(0,180),duration:'',author:a.closest('.bili-video-card')?.querySelector('.bili-video-card__info--author')?.innerText||''})
 }
 return [...seen.values()].slice(0,20)
}"""


def full_tick(page, ctx, watch):
    data = page.evaluate(
        """()=>{const el=document.querySelector('#watchFrame[data-full]');return el?{...el.dataset}:null}"""
    )
    if not data:
        return None
    bv = data["bv"]
    if not re.fullmatch("BV[a-zA-Z0-9]{10}", bv):
        return None
    part = int(data["part"])
    start = int(data["start"])
    if not watch or watch[0] != data["session"]:
        other = ctx.new_page()
        try:
            other.goto(
                f"https://www.bilibili.com/video/{bv}?p={part}&t={start}",
                wait_until="commit",
                timeout=12000,
            )
            other.bring_to_front()
        except Error:
            page.evaluate("window.fullStopped?.('原站加载失败，请返回内嵌播放')")
        return data["session"], other
    other = watch[1]
    if other.is_closed():
        page.evaluate("window.fullStopped?.('原站窗口已关闭，已保留上次同步位置')")
        return None
    u = urlsplit(other.url)
    if (
        u.scheme != "https"
        or u.hostname != "www.bilibili.com"
        or u.path.rstrip("/") != "/video/" + bv
        or parse_qs(u.query).get("p", ["1"]) != [str(part)]
    ):
        page.evaluate("window.fullStopped?.('已切换视频或分集，本集同步已停止')")
        return None
    state = other.evaluate(READ, start)
    if state:
        page.evaluate("x=>window.watchTick?.(...x)", [data["session"], *state])
    return watch


def run(url, profile):
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            str(profile),
            channel="msedge",
            headless=False,
            chromium_sandbox=True,
            no_viewport=True,
            args=["--app=" + url, "--window-size=1440,900"],
        )
        page = next((p for p in ctx.pages if p.url.startswith(url)), None)
        if not page:
            page = ctx.pages[0] if ctx.pages else ctx.new_page()
            page.goto(url)
        for p in ctx.pages:
            if p != page and p.url == "about:blank":
                p.close()
        import time
        from urllib.parse import quote

        results = watch = None
        while not page.is_closed():
            try:
                page.wait_for_timeout(1000)
                tick(page, url)
                if page.url.rstrip("/") == url:
                    watch = full_tick(page, ctx, watch)
                    req = page.evaluate(
                        "()=>{const q=window.bvRequest;window.bvRequest=null;return q}"
                    )
                    if req:
                        if results and not results.is_closed():
                            results.close()
                        token, keyword = req
                        results = ctx.new_page()
                        page.bring_to_front()
                        until = time.monotonic() + 16
                        results.goto(
                            "https://search.bilibili.com/all?keyword="
                            + quote(keyword[:100]),
                            wait_until="commit",
                            timeout=8000,
                        )
                    if results and not results.is_closed():
                        hits = (
                            results.evaluate(RESULTS)
                            if results.url.startswith("https://search.bilibili.com/")
                            else []
                        )
                        if hits or time.monotonic() > until:
                            page.evaluate("v=>window.bvReturn?.(...v)", [token, hits])
                            results.close()
                            results = None
                for p in ctx.pages:
                    if (
                        p != results
                        and p.url.startswith("https://search.bilibili.com/")
                        and page.url.rstrip("/") == url
                    ):
                        choice = p.evaluate(SEARCH)
                        if choice and re.fullmatch(r"BV[a-zA-Z0-9]{10}", choice[0]):
                            page.evaluate("x=>window.selectBV?.(...x)", choice)
                            page.bring_to_front()
            except Error:
                if not ctx.pages:
                    break
        ctx.close()
