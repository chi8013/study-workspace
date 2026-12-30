import os, subprocess, time, sys, webbrowser, socket, json
from pathlib import Path
from urllib.request import build_opener, ProxyHandler

opener = build_opener(ProxyHandler({}))


def ready(url):
    try:
        with opener.open(url + "/openapi.json", timeout=1) as r:
            spec = json.load(r)
        if (
            spec["info"]["title"] != "学习平台"
            or spec["info"]["version"] != "1.10"
            or not {"/banks/import", "/study", "/terms", "/ai", "/plan"}
            <= spec["paths"].keys()
        ):
            return False
        with opener.open(url + "/", timeout=2) as r:
            return (
                r.headers.get_content_type() == "text/html" and b"liquid.js" in r.read()
            )
    except Exception:
        return False


def launch():
    os.chdir(Path(__file__).resolve().parent)
    service = None
    for port in range(8765, 8776):
        url = f"http://127.0.0.1:{port}"
        with socket.socket() as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                if ready(url):
                    break
                continue
        service = subprocess.Popen(
            [
                sys.executable,
                "-X",
                "utf8",
                "-m",
                "uvicorn",
                "main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ]
        )
        for _ in range(100):
            time.sleep(0.2)
            if ready(url):
                break
            if service.poll() is not None:
                raise RuntimeError("服务启动失败，请检查 8765 端口")
        else:
            service.terminate()
            raise RuntimeError("启动超时")
        break
    else:
        raise RuntimeError("没有可用的本地端口")
    print("本机服务地址", url, flush=True)
    edge = (
        Path(os.environ["ProgramFiles(x86)"]) / "Microsoft/Edge/Application/msedge.exe"
    )
    native=Path('native/bin/Untitled/StudyWindow.exe').resolve()
    if native.exists():
        subprocess.Popen([str(native),url,str(Path(os.environ.get('STUDY_HOME','data')).resolve()/'webview2')])
    elif edge.exists():
        try:
            from viewer import run

            run(url, Path(os.environ.get("STUDY_HOME", "data")).resolve() / "viewer")
        except Exception as exc:
            print("桌面播放连接不可用", exc)
            subprocess.Popen([str(edge), "--app=" + url, "--window-size=1440,900"])
    else:
        webbrowser.open(url)
    if service:
        print("本机服务已启动。关闭此窗口可停止本机服务。")
        try:
            service.wait()
        except KeyboardInterrupt:
            service.terminate()


if __name__ == "__main__":
    launch()
