"""URL rules for the agent's browser."""
from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import urlsplit

SIGN_IN = re.compile(r'(^|/)(login|sign-?in|oauth|password|verify|authenticate|authentication)(/|$)', re.I)


def public_host(url: str) -> bool:
    """False for localhost, private networks and names that resolve to them."""
    try:
        host = (urlsplit(url).hostname or '').lower().rstrip('.')
    except ValueError:
        return False
    if '.' not in host and ':' not in host:
        return False
    if re.search(r'(^|\.)(localhost|local|internal|lan|home|corp)$', host):
        return False
    try:
        return ipaddress.ip_address(host).is_global
    except ValueError:
        pass
    try:
        found = socket.getaddrinfo(host, None)
    except (OSError, UnicodeError):
        return True  # it does not resolve here, so the browser cannot reach it either
    return all(ipaddress.ip_address(info[4][0].split('%')[0]).is_global for info in found)


def public_https(url: str) -> bool:
    """True for https URLs on public hosts. Blocks localhost, private IPs and odd ports."""
    try:
        u = urlsplit(url)
    except ValueError:
        return False
    if u.scheme != 'https' or u.username or u.password:
        return False
    try:
        if u.port not in (None, 443):
            return False
    except ValueError:
        return False
    return public_host(url)


def sign_in_page(url: str) -> bool:
    return bool(SIGN_IN.search(urlsplit(url).path))
