#!/usr/bin/env python3
"""Проверка серверов Bulgaria TV: для каждого канала берёт ссылку у воркера, скачивает плейлист и один сегмент.

Запуск:   python3 scripts/check_streams.py                (проверка с этой машины)
          python3 scripts/check_streams.py --iface en0    (из домашней сети мимо VPN, только macOS/Linux с curl)
Выход:    0 — всё хорошо или один неисправный канал; 1 — два и больше неисправных каналов, мёртвый узел или не отвечает воркер.
Результат: таблица в stdout и в $GITHUB_STEP_SUMMARY, подробности в status.json.
Только стандартная библиотека и curl. GitHub Actions считает из США, поэтому узлы, недоступные из РФ (как us.glebul.com),
так не поймать: для этого запускай с --iface из домашней сети.
"""
import argparse, concurrent.futures as cf, json, os, re, subprocess, sys, time
from collections import defaultdict
from urllib.parse import parse_qs, urljoin, urlsplit

UA = 'AppleCoreMedia/1.0.0'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def curl(url, iface, timeout, out='-'):
    cmd = ['curl', '-s', '-m', str(timeout), '-A', UA, '-w', '\n%{http_code} %{size_download} %{time_total}']
    if iface: cmd += ['--interface', iface]
    cmd += ['-o', out, url]
    r = subprocess.run(cmd, capture_output=True, text=True)
    body, _, meta = r.stdout.rpartition('\n')
    parts = meta.split()
    code = int(parts[0]) if parts and parts[0].isdigit() else 0
    return code, body if out == '-' else '', (int(parts[1]) if len(parts) > 1 else 0), (float(parts[2]) if len(parts) > 2 else 0.0)

def try_twice(fn):
    last = None
    for i in range(2):
        last = fn()
        if last[0]: return last
        time.sleep(1.5)
    return last

def channel_ids():
    s = open(os.path.join(ROOT, 'index.html'), encoding='utf8').read()
    return re.findall(r"\{ id:'(\w+)'", s)

def stream_identity(url):
    parsed = urlsplit(url)
    if parsed.path == '/proxy':
        target = parse_qs(parsed.query).get('url', [])
        if target:
            parsed = urlsplit(target[0])
    return (parsed.hostname or '', parsed.path)


def check(cid, worker, iface):
    res = {'id': cid, 'host': '', 'ok': False, 'why': '', 'seg_bytes': 0, 'seg_s': 0.0}
    code, body, _, _ = try_twice(lambda: curl(f'{worker}/stream?channel={cid}', None, 20))
    try: url = json.loads(body)['url']
    except Exception:
        res['why'] = f'воркер: http {code}'; return res
    res['host'], path = stream_identity(url)
    res['stream'] = (res['host'], path)
    if cid != 'evrokom' and re.match(r'^/evrokom(?:_hd)?/', path, re.I):
        res['why'] = 'источник подставил поток Еврокома'
        return res
    for _ in range(2):
        check_playlist(url, iface, res)
        if res['ok']:
            break
    return res

def playlist_uri(playlist, entry):
    url = urljoin(playlist, entry)
    if '?' not in url and '?' in playlist:
        url += '?' + playlist.split('?', 1)[1]
    return url

def check_playlist(pl, iface, res):
    for _ in range(3):
        code, body, _, _ = curl(pl, iface, 12)
        if code != 200 or not body.startswith('#EXTM3U'):
            res['why'] = f'плейлист не открылся (HTTP {code})'
            return
        entries = [line for raw in body.splitlines() if (line := raw.strip()) and not line.startswith('#')]
        if not entries:
            res['why'] = 'плейлист пуст'
            return
        first = playlist_uri(pl, entries[0])
        if stream_identity(first)[1].endswith('.m3u8'):
            pl = first
            continue
        # В live-плейлисте первый сегмент может уже исчезнуть. Берём один из свежих,
        # оставляя последний запасным на случай, если он ещё не доступен на CDN.
        for entry in entries[-2:]:
            segment = playlist_uri(pl, entry)
            code, _, size, secs = curl(segment, iface, 20, out=os.devnull)
            res['seg_bytes'], res['seg_s'] = size, secs
            if code == 200 and size > 50000:
                res['ok'], res['why'] = True, ''
                return
            res['why'] = f'сегмент не скачался (HTTP {code}, {size} Б)'
        return
    res['why'] = 'слишком много вложенных плейлистов'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--worker', default='https://bulgaria-worker.dyaltd.workers.dev')
    ap.add_argument('--iface', default='')
    ap.add_argument('--json', default=os.path.join(ROOT, 'status.json'))
    a = ap.parse_args()
    ids = channel_ids()
    with cf.ThreadPoolExecutor(max_workers=5) as ex:
        results = list(ex.map(lambda c: check(c, a.worker, a.iface), ids))
    by_stream = defaultdict(list)
    for result in results:
        stream = result.pop('stream', None)
        if result['ok']:
            by_stream[stream].append(result)
    for channels in by_stream.values():
        if len(channels) > 1:
            ids = ', '.join(result['id'] for result in channels)
            for result in channels:
                result['ok'] = False
                result['why'] = f'один адрес потока у каналов: {ids}'
    bad = [r for r in results if not r['ok']]
    by_host = defaultdict(lambda: [0, 0])
    for r in results:
        by_host[r['host'] or '(нет ссылки)'][0 if r['ok'] else 1] += 1
    dead_hosts = [h for h, (ok, fail) in by_host.items() if fail >= 2 and ok == 0]
    where = f'через {a.iface}' if a.iface else 'с этой машины'
    lines = [f'## Серверы Bulgaria TV: {len(results) - len(bad)} из {len(results)} каналов играют ({where})', '', '| Узел | Работает | Не работает |', '|---|---|---|']
    for h, (ok, fail) in sorted(by_host.items()): lines.append(f'| {h} | {ok} | {fail} |')
    if bad:
        lines += ['', '| Канал | Узел | Причина |', '|---|---|---|'] + [f"| {r['id']} | {r['host']} | {r['why']} |" for r in bad]
    text = '\n'.join(lines)
    print(text)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf8').write(text + '\n')
    json.dump({'checked_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'where': where, 'hosts': {h: {'ok': v[0], 'fail': v[1]} for h, v in by_host.items()}, 'channels': results}, open(a.json, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    if len(bad) == 1: print(f"::warning::Не играет канал {bad[0]['id']}: {bad[0]['why']}")
    problem = len(bad) >= 2 or dead_hosts or any(r['why'].startswith(('воркер', 'источник подставил')) for r in results)
    if dead_hosts: print('::error::Мёртвый узел: ' + ', '.join(dead_hosts))
    if problem: print(f'::error::Не играют каналы: {", ".join(r["id"] for r in bad)}')
    sys.exit(1 if problem else 0)

if __name__ == '__main__':
    main()
