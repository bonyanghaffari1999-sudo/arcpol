"""Convert ARCPOL logs into bounded, non-secret diagnostic records."""
import datetime
import hashlib
import json
import re
from urllib.parse import unquote, urlsplit

# Only these messages and codes leave the privileged collector.
RULES = [
    ('ENOSPC', r'\bENOSPC\b|no space left on device', 'فضای دیسک یا تعداد inode کافی نیست', 'فضای آزاد و inode را بررسی کنید.'),
    ('EACCES', r'\bEACCES\b|permission denied', 'دسترسی به فایل یا سرویس رد شد', 'مالکیت و مجوز مسیر مورد نیاز سرویس را بررسی کنید.'),
    ('ENOENT', r'\bENOENT\b|no such file or directory', 'فایل یا مسیر مورد نیاز پیدا نشد', 'وجود فایل و مسیر انتشار را بررسی کنید.'),
    ('ECONNREFUSED', r'\bECONNREFUSED\b|connect\(\) failed.*connection refused', 'اتصال به سرویس مقصد برقرار نشد', 'فعال‌بودن سرویس مقصد را بررسی کنید.'),
    ('ETIMEDOUT', r'\bETIMEDOUT\b|upstream timed out|connection timed out', 'زمان پاسخ سرویس به پایان رسید', 'وضعیت و زمان پاسخ سرویس مقصد را بررسی کنید.'),
    ('DB_AUTH', r'ER_ACCESS_DENIED_ERROR|access denied for user', 'پایگاه داده اتصال را نپذیرفت', 'تنظیم اتصال و دسترسی حساب پایگاه داده را بررسی کنید.'),
    ('DB_TABLE', r'ER_NO_SUCH_TABLE|table .* doesn.t exist', 'جدول پایگاه داده پیدا نشد', 'نسخهٔ ساختار پایگاه داده را بررسی کنید.'),
    ('MODULE', r'ERR_MODULE_NOT_FOUND|cannot find (?:module|package)', 'وابستگی برنامه پیدا نشد', 'نصب وابستگی‌ها و نسخهٔ انتشار را بررسی کنید.'),
    ('SYNTAX', r'\bSyntaxError\b|failed to load config', 'خواندن تنظیمات یا کد برنامه ناموفق بود', 'خط و فایل گزارش‌شده در نسخهٔ انتشار را بررسی کنید.'),
    ('TYPE', r'\bTypeError\b', 'نوع داده یا فراخوانی در برنامه نامعتبر بود', 'فایل و خط گزارش‌شده را بررسی کنید.'),
    ('REFERENCE', r'\bReferenceError\b', 'ارجاع برنامه معتبر نبود', 'فایل و خط گزارش‌شده را بررسی کنید.'),
    ('RATE_LIMIT', r'limiting requests|limiting connections', 'درخواست به محدودیت تعداد رسید', 'حجم درخواست و تنظیم محدودیت را بررسی کنید.'),
    ('BLOCKED', r'access forbidden by rule|directory index .* forbidden', 'درخواست طبق تنظیم امنیتی مسدود شد', 'اگر درخواست مجاز بوده است، مسیر و قواعد دسترسی را بررسی کنید.'),
    ('CLIENT_CLOSED', r'client prematurely closed|client closed|broken pipe', 'ارتباط از سمت دریافت‌کننده بسته شد', 'در صورت تکرار، وضعیت شبکه و زمان پاسخ را بررسی کنید.'),
    ('BUFFERED', r'an upstream response is buffered to a temporary file', 'پاسخ سرویس موقتاً روی دیسک ذخیره شد', 'اگر تکرار زیاد است، اندازهٔ پاسخ و تنظیم بافر وب‌سرور را بررسی کنید.'),
    ('CONTROL_GROUP', r'failed to kill control group', 'پایان‌دادن به گروه فرایندهای سرویس ناموفق بود', 'هنگام توقف سرویس، فرایندهای باقی‌مانده را بررسی کنید.'),
    ('TLS', r'SSL_do_handshake|SSL_read|certificate verify|SSL certificate', 'خطای ارتباط امن', 'گواهی و تنظیم ارتباط امن را بررسی کنید.'),
    ('SERVICE_FAILED', r'failed with result|main process exited|failed to start|failed to load config|error when starting', 'راه‌اندازی یا اجرای سرویس ناموفق بود', 'رخدادهای هم‌زمان سرویس را بررسی کنید.'),
]
DESCRIPTIONS = {code: (summary, advice) for code, _, summary, advice in RULES}
DESCRIPTIONS['HTTP'] = ('درخواست مدیریت ناموفق بود', 'مسیر و کد وضعیت درخواست را بررسی کنید.')
DESCRIPTIONS['UNKNOWN'] = ('رخداد طبقه‌بندی‌نشده', 'وضعیت سرویس و رخدادهای هم‌زمان را بررسی کنید.')
CODE_NAMES = set(DESCRIPTIONS)
PUBLIC = {'assets', 'images', 'uploads', 'Uploads', 'telegram', 'optimized', 'catalog-projects', 'documents', 'source-assets', 'icons', 'fonts'}
ADMIN = {'session', 'login', 'logout', 'operations', 'files', 'media', 'upload', 'notes', 'seo', 'google', 'content', 'documents', 'feedback', 'contact-requests', 'telegram-inbox', 'status', 'sms', 'private-media', 'telegram-media'}
METHODS = {'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'}


def classify(message):
    for code, pattern, _, _ in RULES:
        if re.search(pattern, message, re.I):
            return code
    return 'UNKNOWN'


def safe_route(raw):
    try:
        path = unquote(urlsplit(str(raw)).path)
    except ValueError:
        return ''
    if not path.startswith('/') or len(path) > 1024:
        return ''
    parts = [p for p in path.split('/') if p]
    if not parts:
        return '/'
    if len(parts) >= 3 and parts[:2] == ['api', 'admin']:
        name = parts[2] if parts[2] in ADMIN else ''
        return '/api/admin/' + (name or '…')
    if parts[0] == 'api':
        return '/api/…'
    if parts[0] in PUBLIC:
        # Only recognized public filenames are shown. Never retain queries or arbitrary tokens.
        name = parts[-1]
        if re.fullmatch(r'(?:[a-fA-F0-9-]{16,64}|(?:index|article|[A-Za-z]+Page)-[A-Za-z0-9_-]{1,60})\.(?:js|css|jpg|jpeg|png|webp|avif|pdf)', name):
            return '/' + parts[0] + '/' + name
        return '/' + parts[0] + '/…'
    if parts[0] in {'articles', 'projects', 'services', 'about', 'contact', 'admin', 'en', 'pages'}:
        return '/' + parts[0] + ('/…' if len(parts) > 1 else '')
    return '/…'


def stack_frames(message):
    frames = []
    pattern = r'(?:(?:/home/bonyan/arcpol/|file:///home/bonyan/arcpol/)?((?:scripts|src)/[A-Za-z0-9_./-]+\.(?:mjs|js|vue))|(?:/home/bonyan/arcpol/)?(vite\.config\.js)):(\d{1,7})(?::(\d{1,6}))?'
    for m in re.finditer(pattern, message):
        filename = m[1] or m[2]
        if '..' in filename.split('/'):
            continue
        frame = filename + ':' + m[3] + (':' + m[4] if m[4] else '')
        if frame not in frames:
            frames.append(frame)
        if len(frames) == 5:
            break
    return frames


def make_event(source, when, code='UNKNOWN', level='error', route='', method='', frames=None, status=None):
    code = code if code in CODE_NAMES else 'UNKNOWN'
    method = method if method in METHODS else ''
    route = safe_route(route) if route else ''
    frames = (frames or [])[:5]
    summary, advice = DESCRIPTIONS[code]
    key = hashlib.sha256(json.dumps([source, code, route, method, frames[:1], status], ensure_ascii=False).encode()).hexdigest()[:20]
    return {'id': key, 'source': source, 'time': when, 'firstTime': when, 'level': level,
            'code': code, 'summary': summary, 'advice': advice, 'route': route, 'method': method,
            'frames': frames, 'status': status, 'occurrences': 1}


def merge_events(events, limit=200):
    grouped = {}
    for entry in events:
        key = entry['id']
        if key not in grouped:
            grouped[key] = dict(entry)
            continue
        old = grouped[key]
        old['occurrences'] += entry.get('occurrences', 1)
        old['time'] = max(old['time'], entry['time'])
        old['firstTime'] = min(old['firstTime'], entry['firstTime'])
    return sorted(grouped.values(), key=lambda e: e['time'], reverse=True)[:limit]


def journal_events(lines):
    events, pending = [], None
    def flush():
        nonlocal pending
        if not pending:
            return
        message, when = pending['message'], pending['time']
        code = classify(message)
        level = 'warning' if code in {'RATE_LIMIT', 'BLOCKED', 'CLIENT_CLOSED', 'BUFFERED', 'CONTROL_GROUP'} else 'error'
        events.append(make_event('admin', when, code, level, frames=stack_frames(message)))
        pending = None
    for line in lines:
        try:
            row = json.loads(line)
            when = datetime.datetime.fromtimestamp(int(row['__REALTIME_TIMESTAMP']) / 1e6, datetime.timezone.utc).isoformat()
            message = str(row.get('MESSAGE', ''))[:8192]
            pid = str(row.get('_PID', ''))
            try:
                payload = json.loads(message)
            except (ValueError, TypeError):
                payload = None
            if isinstance(payload, dict) and payload.get('event') == 'admin_request_failed':
                flush()
                code = payload.get('code') or 'HTTP'
                status = payload.get('status') if isinstance(payload.get('status'), int) and 500 <= payload['status'] <= 599 else 500
                frames = stack_frames('\n'.join(str(f) for f in (payload.get('frames') or [])[:5]))
                events.append(make_event('admin', when, code, 'error', payload.get('route', ''), payload.get('method', ''), frames, status))
                continue
            stamp = datetime.datetime.fromisoformat(when).timestamp()
            is_continuation = bool(re.match(r'^\s+at\s|^\s*\^|^\s*\[cause\]', message)) or classify(message) != 'UNKNOWN' or bool(re.search(r'error when starting|failed with result|main process exited', message, re.I))
            if pending and pid == pending['pid'] and stamp - pending['stamp'] <= 2 and is_continuation:
                pending['message'] = (pending['message'] + '\n' + message)[:32768]
                continue
            flush()
            if (re.search(r'\b(error|exception|failed|failure|fatal|uncaught)\b|\b(?:TypeError|ReferenceError|SyntaxError)\b', message, re.I)
                    or int(row.get('PRIORITY', 6)) <= 3):
                pending = {'message': message, 'time': when, 'stamp': stamp, 'pid': pid}
        except (ValueError, TypeError, KeyError, OverflowError):
            continue
    flush()
    return events


def nginx_events(lines):
    events = []
    for line in lines:
        stamp = re.match(r'(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d) \[(\w+)\]', line)
        if not stamp:
            continue
        try:
            when = datetime.datetime.strptime(stamp[1], '%Y/%m/%d %H:%M:%S').astimezone(datetime.timezone.utc).isoformat()
        except ValueError:
            continue
        # The request, client, referrer, upstream address and query are never stored.
        request = re.search(r'request: "(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) ([^" ]+)', line)
        code = classify(re.split(r', (?:client|server|request|upstream|host|referrer):', line, maxsplit=1)[0])
        level = 'info' if code in {'BLOCKED', 'CLIENT_CLOSED'} else 'warning' if code in {'RATE_LIMIT', 'BUFFERED'} or stamp[2] == 'warn' else 'error'
        events.append(make_event('nginx', when, code, level, request[2] if request else '', request[1] if request else ''))
    return events
