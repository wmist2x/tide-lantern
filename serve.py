#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Tiny local server for 《潮灯纪行 · 第一夜》.

Usage:
    python serve.py              # http://127.0.0.1:8766/, opens your browser (local only)
    python serve.py --lan        # also visible to friends on the same Wi-Fi/LAN;
                                 # prints the http://<your LAN IP>:<port>/ links
    python serve.py 9000         # use another port
    python serve.py --no-open    # do not open the browser automatically
    python serve.py --lan 9000 --no-open

The game is pure static files. For friends who are NOT on your Wi-Fi, upload the
contents of dist/tide-lantern/ to any static host (Netlify Drop, Cloudflare Pages,
GitHub Pages...) or send them the share zip and let them open index.html.
"""
import functools
import http.server
import os
import socket
import socketserver
import sys
import threading
import webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
    }

    def log_message(self, fmt, *args):
        pass  # keep the console quiet


class Server(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def lan_addresses():
    """Best-effort list of this machine's LAN IPv4 addresses (no external calls)."""
    found = []

    def add(ip):
        if ip and not ip.startswith("127.") and not ip.startswith("169.254.") and ip not in found:
            found.append(ip)

    try:
        # The UDP connect does not send any packet; it only asks the OS which local
        # interface would be used to reach the outside world.
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("10.255.255.255", 1))
            add(s.getsockname()[0])
        finally:
            s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            add(info[4][0])
    except OSError:
        pass
    return found


def main():
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    port = int(args[0]) if args else 8766
    lan = "--lan" in flags or "--host" in flags
    host = "0.0.0.0" if lan else "127.0.0.1"
    handler = functools.partial(Handler, directory=HERE)
    with Server((host, port), handler) as httpd:
        local_url = f"http://127.0.0.1:{port}/"
        print(f"《潮灯纪行》已点灯：{local_url}")
        if lan:
            ips = lan_addresses()
            if ips:
                print("同一 Wi-Fi 下的朋友可以打开：")
                for ip in ips:
                    print(f"  http://{ip}:{port}/")
                print("如果朋友打不开，请让 Windows 防火墙放行 Python 的专用网络入站，并确认路由器没有开启访客隔离。")
            else:
                print("没有找到局域网地址；请确认这台机器已经连上 Wi-Fi 或网线。")
            print("只把链接发给信得过的朋友；关闭本窗口即停止分享。按 Ctrl+C 熄灯。")
        else:
            print("当前只允许本机访问。要给同一 Wi-Fi 的朋友玩，请运行：python serve.py --lan")
            print("按 Ctrl+C 熄灯。")
        if "--no-open" not in flags:
            threading.Timer(0.7, lambda: webbrowser.open(local_url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n灯还亮在镇口，下次再来。")


if __name__ == "__main__":
    main()
