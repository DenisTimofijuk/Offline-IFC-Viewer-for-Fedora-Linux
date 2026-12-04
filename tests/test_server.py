import http.client
from pathlib import Path
import sys
import threading
import unittest
from http.server import ThreadingHTTPServer
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import Handler, CSP


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, path, method='GET', headers=None):
        connection = http.client.HTTPConnection(*self.server.server_address)
        connection.request(method, path, headers=headers or {})
        response = connection.getresponse()
        result = response.status, dict(response.headers), response.read()
        connection.close()
        return result

    def test_assets_and_policy(self):
        status, headers, body = self.request('/')
        self.assertEqual(status, 200)
        self.assertIn(b'Offline IFC Viewer', body)
        self.assertEqual(headers['Content-Security-Policy'], CSP)
        self.assertIn("connect-src 'self'", CSP)
        self.assertNotIn("'unsafe-inline'", CSP)
        self.assertEqual(headers['X-Content-Type-Options'], 'nosniff')
        status, headers, _ = self.request('/vendor/web-ifc.wasm')
        self.assertEqual(status, 200)
        self.assertEqual(headers['Content-Type'], 'application/wasm')
        self.assertEqual(self.server.server_address[0], '127.0.0.1')
        for path in ['/units.js', '/icon.svg', '/LICENSE.txt', '/THIRD-PARTY-NOTICES.txt']:
            self.assertEqual(self.request(path)[0], 200)

    def test_private_paths_never_served(self):
        for path in ['/../package.json', '/%2e%2e/package.json', '/package.json',
                     '/server.py', '/private.ifc', '/vendor/', '/?x=1']:
            with self.subTest(path=path):
                self.assertEqual(self.request(path)[0], 404)

    def test_rejects_foreign_host_and_upload(self):
        self.assertEqual(self.request('/', headers={'Host': 'example.org'})[0], 403)
        self.assertEqual(self.request('/', method='POST')[0], 501)
