"""URL rules for the agent's browser."""
from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlsplit

SIGN_IN = re.compile(r'(^|/)(login|sign-?in|oauth|password|verify|authenticate|authentication)(/|$)', re.I)


def public_https(url: str) -> bool:
    """True for https URLs on public hosts. Blocks localhost, private IPs and odd ports."""
    try:
        u = urlsplit(url)
    except ValueError:
        return False
    host = (u.hostname or '').lower()
    if u.scheme != 'https' or not host or u.username or u.password or '.' not in host:
        return False
    try:
        if u.port not in (None, 443):
            return False
    except ValueError:
        return False
    if re.search(r'(^|\.)(localhost|local|internal|lan|home|corp)$', host):
        return False
    try:
        ip = ipaddress.ip_address(host.strip('[]'))
        return ip.is_global
    except ValueError:
        return True


def sign_in_page(url: str) -> bool:
    return bool(SIGN_IN.search(urlsplit(url).path))
