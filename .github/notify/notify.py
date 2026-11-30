#!/usr/bin/env python3
"""Zawaya HQ push sender (runs on GitHub Actions every ~10 min; no AI, no Mac).

Reads the board doc + sys/notify + sys/presence from Firestore REST, decides which
notifications are due (window-based, deduped), records the keys, then sends Web Push.
Logs are public on a public repo, so this prints COUNTS ONLY — never titles, endpoints or ids.

Env: HQ_KEY (board key), VAPID_PRIVATE (raw 32-byte b64url), optional VAPID_SUBJECT, HQ_TEST=1.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import webpush  # noqa: E402

TZ = timezone(timedelta(hours=4))  # Asia/Muscat, no DST
PROJECT = 'zawaya-hq-ga'
NAMES = {'hassan': 'حسن', 'yaqeen': 'يقين', 'sanad': 'سند'}
PEOPLE = ('hassan', 'yaqeen')
DAYS = ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']


def api_key():
    k = os.environ.get('FIRE_API')
    if k:
        return k
    cfg = open(os.path.join(os.path.dirname(__file__), '..', '..', 'js', 'config.js'), encoding='utf-8').read()
    return re.search(r'apiKey:"([^"]+)"', cfg).group(1)


KEY = os.environ['HQ_KEY'].strip()
API = api_key()
BASE = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents/boards/{KEY}'


def http(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={'Content-Type': 'application/json'} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise SystemExit(f'firestore {method} failed: HTTP {e.code}')


def fv(v):
    if 'mapValue' in v:
        return {a: fv(b) for a, b in (v['mapValue'].get('fields') or {}).items()}
    if 'arrayValue' in v:
        return [fv(x) for x in v['arrayValue'].get('values', [])]
    for t in ('stringValue', 'booleanValue', 'timestampValue'):
        if t in v:
            return v[t]
    if 'integerValue' in v:
        return int(v['integerValue'])
    if 'doubleValue' in v:
        return v['doubleValue']
    return None


def tv(x):
    if isinstance(x, dict):
        return {'mapValue': {'fields': {k: tv(v) for k, v in x.items()}}}
    if isinstance(x, bool):
        return {'booleanValue': x}
    if isinstance(x, int):
        return {'integerValue': str(x)}
    if x is None:
        return {'nullValue': None}
    return {'stringValue': str(x)}


def doc(path=''):
    d = http('GET', f'{BASE}{path}?key={API}')
    return {k: fv(v) for k, v in ((d or {}).get('fields') or {}).items()}


def parse(ts):
    try:
        d = datetime.fromisoformat(str(ts).replace('Z', '+00:00'))
        return d if d.tzinfo else d.replace(tzinfo=TZ)
    except Exception:
        return None


def t12(hhmm):
    try:
        h, m = map(int, str(hhmm)[:5].split(':'))
    except Exception:
        return ''
    return f"{(h % 12) or 12}:{m:02d} {'ص' if h < 12 else 'م'}"


def mins(hhmm):
    try:
        h, m = map(int, str(hhmm)[:5].split(':'))
        return h * 60 + m
    except Exception:
        return None


def in_quiet(now_m, q):
    a, b = mins((q or {}).get('from', '22:00')), mins((q or {}).get('to', '07:00'))
    if a is None or b is None or a == b:
        return False
    return a <= now_m < b if a < b else (now_m >= a or now_m < b)


def short(s, n=90):
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    return s if len(s) <= n else s[: n - 1] + '…'


def main():
    now = datetime.now(TZ)
    today, tomorrow, yesterday = now.date().isoformat(), (now + timedelta(days=1)).date().isoformat(), (now - timedelta(days=1)).date().isoformat()
    now_m = now.hour * 60 + now.minute
    st = doc()
    if not st:
        print('board unreachable')
        return 1
    devices = {i: d for i, d in (st.get('devices') or {}).items() if isinstance(d, dict) and (d.get('sub') or {}).get('endpoint')}
    sysn = doc('/sys/notify')
    sent = sysn.get('sent') or {}
    cursor = sysn.get('cursor') or {}
    lastchg = sysn.get('lastchg') or {}
    presence = doc('/sys/presence')
    tasks = [dict(v, id=k) for k, v in (st.get('tasks') or {}).items() if isinstance(v, dict)]
    events = [dict(v, id=k) for k, v in (st.get('events') or {}).items() if isinstance(v, dict)]
    log = sorted([dict(v, id=k) for k, v in (st.get('log') or {}).items() if isinstance(v, dict)], key=lambda x: str(x.get('at')))
    open_t = [t for t in tasks if t.get('status') != 'done' and not t.get('off_board')]

    def mine(x, p):
        return not x.get('owner') or x.get('owner') == p

    def badge(p):
        return sum(1 for t in open_t if t.get('due') and t['due'] <= today and mine(t, p))

    out = []  # (device_id, payload, ttl, urgency, topic, dedupe_key)
    test = os.environ.get('HQ_TEST') == '1'
    for dev_id, dev in devices.items():
        p = dev.get('who') if dev.get('who') in PEOPLE else 'hassan'
        pr = dev.get('prefs') or {}
        quiet = in_quiet(now_m, pr.get('quiet'))
        name = NAMES[p]
        n_badge = badge(p)

        def add(kind, key, title, body, go, ttl=4 * 3600, urgency='normal', tag=None):
            k = f'{kind}:{dev_id}:{key}'
            if k in sent:
                return
            topic = re.sub(r'[^A-Za-z0-9_-]', '', tag or kind)[:32] or kind  # Topic header: <=32 url-safe chars
            out.append((dev_id, {'t': title, 'b': body, 'tag': tag or kind, 'go': go, 'n': n_badge}, ttl, urgency, topic, k))

        if test:
            add('test', now.strftime('%Y%m%d%H%M'), 'تنبيه من المقر ✔', f'وصل التنبيه يا {name} — الإرسال من الخادم يعمل', 'today', ttl=900)
            continue
        # events soon — may pass quiet hours if allowed
        if pr.get('events', True) and (not quiet or pr.get('events_in_quiet')):
            lead = int(pr.get('lead') or 60)
            for e in events:
                if e.get('date') != today or not e.get('time') or not mine(e, p):
                    continue
                d = mins(e['time']) - now_m
                if 0 < d <= lead:
                    title = f"⏰ بعد {'ساعة' if d >= 55 and d <= 65 else str(d) + ' دقيقة'}: {short(e.get('title'), 60)}"
                    add('ev', f"{e['id']}:{e['date']}T{e['time']}", title, t12(e['time']), f"event:{e['id']}", ttl=max(60, d * 60), urgency='high', tag=f"ev-{e['id']}")
        if quiet:
            continue
        mine_today = [t for t in open_t if t.get('due') == today and mine(t, p)]
        overdue = [t for t in open_t if t.get('due') and t['due'] < today and mine(t, p)]
        ev_today = [e for e in events if e.get('date') == today and mine(e, p)]
        # morning brief
        if pr.get('brief', True):
            start = mins(pr.get('brief_at') or '08:00') or 480
            if start <= now_m < 12 * 60 and (mine_today or ev_today or overdue):
                first = (mine_today or overdue or ev_today)[0]
                body = f"عندك {len(mine_today)} مهام اليوم و{len(ev_today)} موعد — أولها: «{short(first.get('title'), 50)}»"
                if overdue:
                    body += f' · {len(overdue)} متأخرة'
                add('brief', today, f'صباح الخير يا {name} ☀️', body, 'today')
        if pr.get('events', True) and 20 * 60 <= now_m < 21 * 60 + 30:
            for e in events:
                if e.get('date') == tomorrow and mine(e, p):
                    add('eve', f"{e['id']}:{tomorrow}", f"غداً: {short(e.get('title'), 70)}",
                        f"{DAYS[(now + timedelta(days=1)).weekday()]} · {t12(e['time']) if e.get('time') else 'طوال اليوم'}", f"event:{e['id']}", tag=f"ev-{e['id']}")
        if pr.get('due', True):
            if 16 * 60 <= now_m < 20 * 60 and mine_today:
                extra = f' و{len(mine_today) - 1} غيرها' if len(mine_today) > 1 else ''
                add('due', today, 'باقي لك اليوم ✍️', f"«{short(mine_today[0].get('title'), 60)}»{extra}", 'today')
            if 10 * 60 <= now_m < 13 * 60:
                for t in overdue:
                    if t['due'] == yesterday:
                        add('over', f"{t['id']}:{t['due']}", f"تأخّرت: «{short(t.get('title'), 60)}»", 'كانت أمس — أنجزها أو غيّر موعدها', f"task:{t['id']}", tag=f"over-{t['id']}")
        # changes by others (partner / Sanad)
        if pr.get('changes', True):
            marks = [parse(cursor.get(dev_id))] + [parse(v.get('at')) for v in presence.values() if isinstance(v, dict) and v.get('who') == p]
            marks = [s for s in marks if s]
            seen_at = max(marks) if marks else None
            if seen_at is None:
                cursor[dev_id] = now.isoformat()  # first run for this device: start from now, no history flood
                continue
            fresh = [x for x in log if x.get('by') and x.get('by') != p and x.get('op') != 'request' and (parse(x.get('at')) or now) > seen_at]
            last = parse(lastchg.get(dev_id))
            if fresh and (last is None or now - last >= timedelta(minutes=30)):
                def line(x):
                    return f"{NAMES.get(x.get('by'), x.get('by'))}: {short(x.get('text'), 80)}"
                if len(fresh) == 1:
                    title, body = ('🤖 سند حدّث المقر' if fresh[0].get('by') == 'sanad' else f"{NAMES.get(fresh[0].get('by'), '')} حدّث المقر"), short(fresh[0].get('text'), 140)
                else:
                    title, body = f'{len(fresh)} تحديثات في المقر', '\n'.join(line(x) for x in fresh[-2:])
                add('chg', fresh[-1]['id'], title, body, 'log', tag='changes')
                cursor[dev_id] = fresh[-1].get('at') or now.isoformat()
                lastchg[dev_id] = now.isoformat()

    if os.environ.get('HQ_DRY') == '1':  # local check: decide only, write/send nothing
        print(f'DRY devices={len(devices)} queued={len(out)} kinds={sorted(set(k.split(":")[0] for *_, k in out))}')
        return 0
    # record dedupe keys BEFORE sending (late/duplicate runs stay harmless)
    for *_, k in out:
        sent[k] = now.isoformat()
    cutoff = now - timedelta(days=8)
    sent = {k: v for k, v in sent.items() if (parse(v) or now) > cutoff}
    for m in (cursor, lastchg):
        for k in list(m):
            if k not in devices:
                m.pop(k, None)
    http('PATCH', f'{BASE}/sys/notify?key={API}', {'fields': {
        'sent': tv(sent), 'cursor': tv(cursor), 'lastchg': tv(lastchg), 'run': tv({'at': now.isoformat(), 'queued': len(out)})}})

    priv = webpush.private_key_from_b64(os.environ['VAPID_PRIVATE'].strip())
    subject = os.environ.get('VAPID_SUBJECT') or 'mailto:golden.angles.om@gmail.com'
    ok = gone = fail = 0
    for dev_id, payload, ttl, urg, topic, _k in out:
        try:
            code = webpush.send(devices[dev_id]['sub'], payload, priv, subject=subject, ttl=ttl, urgency=urg, topic=topic)
        except Exception:
            code = 0
        if code in (200, 201, 202):
            ok += 1
        elif code in (404, 410):
            gone += 1
            http('PATCH', f'{BASE}?key={API}&updateMask.fieldPaths=devices.{dev_id}&currentDocument.exists=true', {'fields': {}})
        else:
            fail += 1
    print(f'devices={len(devices)} queued={len(out)} sent={ok} gone={gone} failed={fail}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
