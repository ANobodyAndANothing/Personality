#!/usr/bin/env python3
"""
Генератор OG-картинки главной: живая сцена травы и солнца из utils/grassScene.js
пересобирается в статичный кадр 1200x630 и лежит в public/images/og-main.jpg.

Запуск из окружения playwright:
~/.local/share/pwenv/bin/python scripts/og/make-og.py

Сцену и её зависимость useCanvas отдаём с этого же сервера, чтобы браузер
загрузил их как обычные модули без CORS и без публичной папки; алиас ~/ в
grassScene подменяется на относительный путь прямо при выдаче.
"""
import http.server
import re
import subprocess
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

ROUTES = {
    '/og.html': ROOT / 'scripts/og/og.html',
    '/cover-kwork.html': ROOT / 'scripts/og/cover-kwork.html',
    '/grassScene.js': ROOT / 'utils/grassScene.js',
    '/useCanvas.js': ROOT / 'composables/useCanvas.js',
}

TEXT = 'text/javascript'


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        # у пути может быть query-строка (тексты обложки) — для роутинга она не нужна
        path = ROUTES.get(self.path.split('?')[0])
        if not path:
            self.send_error(404)
            return

        body = path.read_bytes()
        if path.name == 'grassScene.js':
            body = body.replace(b"from '~/composables/useCanvas'", b"from '/useCanvas.js'")

        # html-страница со скриптовым content-type не рендерится — тип по расширению
        ctype = 'text/html; charset=utf-8' if path.suffix == '.html' else TEXT
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def main(page='og.html', out=None):
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 8899), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch()
        pg = browser.new_page(viewport={'width': 1200, 'height': 630}, device_scale_factor=2)
        pg.on('console', lambda m: print('CONSOLE', m.type, m.text[:300]))
        pg.on('pageerror', lambda e: print('PAGEERROR', str(e)[:500]))
        pg.goto(f'http://127.0.0.1:8899/{page}', wait_until='networkidle')
        pg.wait_for_function('window.__ready === true')
        pg.wait_for_timeout(600)  # шрифты должны дорисоваться
        pg.locator('#wrap').screenshot(path='/tmp/og-raw.png')
        browser.close()

    server.shutdown()

    out = Path(out) if out else ROOT / 'public/images/og-main.jpg'
    subprocess.run(
        ['convert', '/tmp/og-raw.png', '-resize', '1200x630', '-quality', '90', str(out)],
        check=True,
    )
    print('saved', out)


if __name__ == '__main__':
    import sys

    main(*sys.argv[1:])