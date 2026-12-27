#!/usr/bin/env python3
"""Collect bounded, privacy-safe ARCPOL operational metrics for the admin panel."""
import datetime
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from diagnostics import journal_events, nginx_events, merge_events

OUTPUT = Path('/run/arcpol-observability/snapshot.json')
SERVICES = ('arcpol-admin.service', 'nginx.service', 'mariadb.service')
LOG = Path('/var/log/nginx')


def run(args, timeout=5):
    try:
        return subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=True).stdout
    except (OSError, subprocess.SubprocessError):
        return ''


def tail_lines(path, limit=2 * 1024 * 1024):
    try:
        with path.open('rb') as f:
            size = f.seek(0, 2)
            f.seek(max(0, size - limit))
            if size > limit:
                f.readline()
            return f.read().decode('utf-8', 'replace').splitlines()
    except OSError:
        return []


def service_state(name):
    fields = ('ActiveState', 'SubState', 'MainPID', 'MemoryCurrent', 'ActiveEnterTimestampUSec', 'NRestarts')
    data = dict(line.split('=', 1) for line in run(['/usr/bin/systemctl', 'show', name, *('--property=' + x for x in fields)]).splitlines() if '=' in line)
    def number(key):
        value = data.get(key, '')
        return int(value) if value.isdigit() and int(value) < 2**63 else None
    return {'name': name, 'state': data.get('ActiveState', 'unknown'), 'subState': data.get('SubState', 'unknown'),
            'memoryBytes': number('MemoryCurrent') if name == 'arcpol-admin.service' else None, 'restarts': number('NRestarts') if name == 'arcpol-admin.service' else None}


def host_metrics():
    mem = {}
    for line in Path('/proc/meminfo').read_text().splitlines():
        key, value = line.split(':', 1)
        if key in ('MemTotal', 'MemAvailable'):
            mem[key] = int(value.split()[0]) * 1024
    disk = shutil.disk_usage('/')
    return {'load': list(os.getloadavg()), 'cpuCount': os.cpu_count(),
            'memoryTotal': mem.get('MemTotal'), 'memoryAvailable': mem.get('MemAvailable'),
            'diskTotal': disk.total, 'diskFree': disk.free, 'uptimeSeconds': int(float(Path('/proc/uptime').read_text().split()[0]))}


def probe(path):
    out = run(['/usr/bin/curl', '--silent', '--output', '/dev/null', '--max-time', '3', '--user-agent', 'arcpol-health-probe', '--noproxy', '*',
               '--resolve', 'arcpol.com:443:127.0.0.1', '--write-out', '%{http_code} %{time_total}',
               'https://arcpol.com' + path], timeout=5).split()
    try:
        return {'path': path, 'status': int(out[0]), 'seconds': float(out[1])}
    except (ValueError, IndexError):
        return {'path': path, 'status': 0, 'seconds': None}


def app_events():
    output = run(['/usr/bin/journalctl', '-u', 'arcpol-admin.service', '--since=-24h', '-n', '1500', '-o', 'json', '--no-pager'])
    return journal_events(output.splitlines())


def web_events():
    return nginx_events(tail_lines(LOG / 'arcpol-error.log', 2 * 1024 * 1024))


def requests_summary(now):
    counts = {'total': 0, 'clientErrors': 0, 'serverErrors': 0, 'durationMs': 0, 'routes': {}}
    for line in tail_lines(LOG / 'arcpol-access.log'):
        try:
            row = json.loads(line)
            stamp = datetime.datetime.fromisoformat(row['time'])
            if not 0 <= (now - stamp).total_seconds() <= 900:
                continue
            status = int(row['status'])
            counts['total'] += 1
            counts['clientErrors'] += int(400 <= status < 500)
            counts['serverErrors'] += int(status >= 500)
            counts['durationMs'] += max(0, min(60000, float(row['duration']) * 1000))
            route = row.get('route', 'other')
            if route in ('home', 'articles', 'projects', 'services', 'about', 'contact', 'other'):
                counts['routes'][route] = counts['routes'].get(route, 0) + 1
        except (ValueError, TypeError, KeyError):
            continue
    counts['averageMs'] = round(counts['durationMs'] / counts['total']) if counts['total'] else None
    del counts['durationMs']
    try:
        counts['limited'] = (LOG / 'arcpol-access.log').stat().st_size > 2 * 1024 * 1024
    except OSError:
        counts['limited'] = False
    return counts


def main():
    now = datetime.datetime.now(datetime.timezone.utc)
    services = [service_state(name) for name in SERVICES]
    probes = [probe('/'), probe('/api/admin/session')]
    events = app_events() + web_events()
    cutoff = now - datetime.timedelta(hours=24)
    events = [e for e in events if datetime.datetime.fromisoformat(e['time']) >= cutoff]
    events = merge_events(events)
    data = {'generatedAt': now.isoformat(), 'host': host_metrics(), 'services': services, 'probes': probes,
            'requests': requests_summary(now), 'events': events[:200]}
    OUTPUT.parent.mkdir(mode=0o750, parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(dir=OUTPUT.parent)
    try:
        with os.fdopen(fd, 'w') as f:
            json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
            f.flush()
            os.fchmod(f.fileno(), 0o640)
        os.replace(temp, OUTPUT)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


if __name__ == '__main__':
    main()
