"""Start Job2O:  python -m job2o  [--port 4174] [--no-open] [--host 127.0.0.1]"""
from __future__ import annotations

import argparse
import socket
import sys
import threading
import webbrowser

from . import __version__, config


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog='job2o', description='Job2O desktop job-application assistant')
    parser.add_argument('--port', type=int, default=4174)
    parser.add_argument('--host', default='127.0.0.1',
                        help='Keep 127.0.0.1. On a VPS use an SSH tunnel instead of exposing the port.')
    parser.add_argument('--no-open', action='store_true', help='Do not open the browser automatically')
    args = parser.parse_args(argv)

    try:
        import uvicorn
    except ImportError:
        print('Dependencies are missing. Run install.ps1 (Windows) or install.sh (Mac/Linux) first.')
        return 1
    with socket.socket() as probe:
        if probe.connect_ex(('127.0.0.1', args.port)) == 0:
            print(f'Port {args.port} is already in use. Is Job2O already running? Open http://127.0.0.1:{args.port}/')
            return 1

    from . import server
    server.configure(args.host, args.port)
    server.start_background()
    url = f'http://127.0.0.1:{args.port}/'
    key = 'OpenAI key found' if config.openai_key() else 'No OpenAI key yet (add one in Settings)'
    print(f'Job2O {__version__} · {url} · {key}\nData folder: {config.DATA}\nKeep this window open. Press Ctrl+C to stop.', flush=True)
    if not args.no_open:
        threading.Timer(1.0, webbrowser.open, args=(url,)).start()
    uvicorn.run(server.app, host=args.host, port=args.port, log_level='warning')
    return 0


if __name__ == '__main__':
    sys.exit(main())
