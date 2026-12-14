from pathlib import Path
from hashlib import scrypt
from hmac import compare_digest
from collections import deque
from time import monotonic
import json

ACCOUNT = Path(__file__).with_name('.tutorial-account.json')
failures = deque()


def authenticate(handler):
    # Local.service_lock serializes login requests.
    now = monotonic()
    while failures and now-failures[0] >= 60:
        failures.popleft()
    if len(failures) >= 5:
        return handler.reply(b'{}',429)
    try:
        length = int(handler.headers.get('Content-Length', '0'))
        if not 0 < length <= 2048:
            return handler.reply(b'{}',400)
        credentials = json.loads(handler.rfile.read(length))
        account = json.loads(ACCOUNT.read_text(encoding='utf8'))
        email = credentials['email'].strip().casefold().encode()
        digest = scrypt(credentials['password'].encode(), salt=bytes.fromhex(account['salt']),
                        n=32768, r=8, p=3, maxmem=67108864, dklen=32)
        valid = compare_digest(digest.hex(),account['hash']) & compare_digest(email,account['email'].casefold().encode())
    except (ValueError, KeyError, TypeError, AttributeError, OSError):
        return handler.reply(b'{}',400)
    if not valid:
        failures.append(now)
        return handler.reply(b'{}',401)
    failures.clear()
    return handler.reply(json.dumps({'uid':account['uid']}).encode())
