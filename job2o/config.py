"""Paths, secrets and user settings.

Everything personal lives in the data folder (default ``~/.job2o``), never in
the repository. Set ``JOB2O_HOME`` to move it, for example on a VPS.
"""
from __future__ import annotations

import json
import os
import re
import threading
from dataclasses import asdict, dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
DATA = Path(os.getenv('JOB2O_HOME') or Path.home() / '.job2o').expanduser()

_lock = threading.Lock()


def data_dir() -> Path:
    DATA.mkdir(parents=True, exist_ok=True)
    return DATA


def _read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if path.is_file():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            name, _, value = line.partition('=')
            values[name.strip()] = value.strip().strip('"\'')
    return values


def env(name: str, default: str = '') -> str:
    """Process environment wins, then the data folder .env, then the repo .env."""
    if os.getenv(name):
        return os.environ[name].strip()
    for path in (DATA / '.env', ROOT / '.env'):
        value = _read_env(path).get(name)
        if value:
            return value
    return default


def openai_key() -> str:
    return env('OPENAI_API_KEY')


def model() -> str:
    return env('OPENAI_MODEL') or env('OPENAI_CV_MODEL') or load().model


KEY_SHAPE = re.compile(r'sk-[A-Za-z0-9_\-]{20,200}')


def save_openai_key(key: str) -> None:
    """Store the key in the data folder .env, readable only by this user."""
    key = key.strip()
    if key and not KEY_SHAPE.fullmatch(key):
        raise ValueError('That does not look like an OpenAI API key (it should start with sk-).')
    save_secret('OPENAI_API_KEY', key)


def save_secret(name: str, value: str) -> None:
    """Write one secret to the data folder .env (mode 600). An empty value removes it."""
    if not re.fullmatch(r'[A-Z][A-Z0-9_]{1,40}', name) or not re.fullmatch(r'[\w\-.]{0,200}', value):
        raise ValueError('Invalid value.')
    path = data_dir() / '.env'
    with _lock:
        values = _read_env(path)
        if value:
            values[name] = value
        else:
            values.pop(name, None)
        path.write_text(''.join(f'{k}={v}\n' for k, v in values.items()), encoding='utf-8')
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass


@dataclass
class Settings:
    model: str = 'gpt-5.4-mini'
    # LinkedIn: 'assist' prepares the message and the user presses Send.
    # 'auto' sends by itself. It must be switched on explicitly.
    linkedin_mode: str = 'assist'
    linkedin_daily_invites: int = 15
    linkedin_daily_messages: int = 25
    headless: bool = False
    # Extra job sources like 'greenhouse:token', 'lever:token', 'ashby:token' (added to the built-in list).
    job_sources: list[str] = field(default_factory=list)
    skip_default_sources: bool = False

    def public(self) -> dict:
        return asdict(self)


LIMITS = {'linkedin_daily_invites': (1, 40), 'linkedin_daily_messages': (1, 60)}


def load() -> Settings:
    path = DATA / 'settings.json'
    try:
        raw = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        raw = {}
    settings = Settings()
    for name, value in raw.items():
        if hasattr(settings, name) and isinstance(value, type(getattr(settings, name))):
            setattr(settings, name, value)
    return settings


def update(changes: dict) -> Settings:
    with _lock:
        settings = load()
        for name, value in changes.items():
            if not hasattr(settings, name):
                raise ValueError(f'Unknown setting: {name}')
            current = getattr(settings, name)
            if not isinstance(value, type(current)) or isinstance(value, bool) != isinstance(current, bool):
                raise ValueError(f'Invalid value for {name}')
            if name == 'linkedin_mode' and value not in ('assist', 'auto'):
                raise ValueError('linkedin_mode must be assist or auto')
            if name in LIMITS:
                low, high = LIMITS[name]
                if not low <= value <= high:
                    raise ValueError(f'{name} must be between {low} and {high}')
            if name == 'job_sources':
                if len(value) > 60 or not all(isinstance(b, str) and re.fullmatch(r'(greenhouse|lever|ashby):[A-Za-z0-9_-]{1,80}', b) for b in value):
                    raise ValueError('Use sources like greenhouse:company, lever:company or ashby:company')
            if name == 'model' and not re.fullmatch(r'[A-Za-z0-9._:-]{1,80}', value):
                raise ValueError('Invalid model name')
            setattr(settings, name, value)
        (data_dir() / 'settings.json').write_text(json.dumps(asdict(settings), indent=2), encoding='utf-8')
        return settings
