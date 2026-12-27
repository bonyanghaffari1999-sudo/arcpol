import json
import unittest

from diagnostics import journal_events, make_event, merge_events, nginx_events, safe_route, stack_frames


class DiagnosticsTest(unittest.TestCase):
    def test_redaction_and_grouping(self):
        self.assertEqual(safe_route('/api/admin/files/download?token=secret'), '/api/admin/files')
        self.assertEqual(safe_route('/private/secret-token'), '/…')
        self.assertEqual(stack_frames('at /home/bonyan/arcpol/scripts/file.mjs:12:3\nat /etc/secret:9'), ['scripts/file.mjs:12:3'])
        a = make_event('admin', '2026-12-18T10:00:00+00:00', 'ENOSPC', frames=['scripts/file.mjs:12:3'])
        b = make_event('admin', '2026-12-18T11:00:00+00:00', 'ENOSPC', frames=['scripts/file.mjs:12:3'])
        result = merge_events([a, b])[0]
        self.assertEqual((result['occurrences'], result['firstTime'], result['time']), (2, a['time'], b['time']))

    def test_journal_and_nginx(self):
        def line(message):
            return json.dumps({'__REALTIME_TIMESTAMP': '1797588000000000', '_PID': '1', 'PRIORITY': '3', 'MESSAGE': message})
        events = journal_events([line('Error: ENOSPC: secret'), line('    at /home/bonyan/arcpol/scripts/file.mjs:12:3')])
        self.assertEqual(events[0]['code'], 'ENOSPC')
        self.assertEqual(events[0]['frames'], ['scripts/file.mjs:12:3'])
        self.assertNotIn('secret', json.dumps(events))
        payload = {'event': 'admin_request_failed', 'code': 'TYPE', 'method': 'POST', 'route': '/api/admin/files?secret', 'status': 500, 'frames': ['scripts/file.mjs:12:3']}
        event = journal_events([line(json.dumps(payload))])[0]
        self.assertEqual((event['code'], event['route'], event['status']), ('TYPE', '/api/admin/files', 500))
        events = nginx_events(['2026/12/18 10:00:00 [error] access forbidden by rule, client: 1.2.3.4, request: "GET /private/secret?token=abc HTTP/1.1"'])
        self.assertEqual((events[0]['code'], events[0]['level']), ('BLOCKED', 'info'))
        self.assertNotIn('secret', json.dumps(events))
        self.assertNotIn('1.2.3.4', json.dumps(events))


if __name__ == '__main__':
    unittest.main()
