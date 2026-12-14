import http.client
import socket
import threading
import unittest
from local_agent import LocalServer, Local, HOST


class BrowserConnections(unittest.TestCase):
    def test_idle_preconnect_does_not_block_page(self):
        with LocalServer(('127.0.0.1', 0), Local) as server:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                with socket.create_connection(server.server_address, timeout=2):
                    client = http.client.HTTPConnection(*server.server_address, timeout=3)
                    try:
                        client.request('GET', '/', headers={'Host': HOST})
                        page = client.getresponse()
                        self.assertEqual(page.status, 200)
                        self.assertIn(b'window.localComputer=true', page.read())
                    finally:
                        client.close()
            finally:
                server.shutdown()
                worker.join(2)

    def test_desktop_reclaims_idle_pilot_port(self):
        import tempfile
        import time
        from pathlib import Path
        from unittest.mock import patch
        import local_agent
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(local_agent, 'HANDOFF', Path(tmp)/'request'):
                pilot = LocalServer(('127.0.0.1', 0), Local)
                address = pilot.server_address
                def run():
                    with pilot:
                        pilot.serve_forever(poll_interval=.05)
                worker = threading.Thread(target=run, daemon=True)
                worker.start()
                switch = threading.Thread(target=local_agent.wait_for_desktop,
                                          args=(pilot,time.time()-2),daemon=True)
                switch.start()
                local_agent.HANDOFF.touch()
                worker.join(3)
                self.assertFalse(worker.is_alive())
                with LocalServer(address, Local) as desktop:
                    self.assertEqual(desktop.server_address, address)
