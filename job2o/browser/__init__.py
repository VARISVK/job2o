"""Browser helpers."""
from .. import config


def launch_options() -> dict:
    """Use Playwright's bundled Chromium, or an installed Chrome/Edge via JOB2O_BROWSER=chrome|msedge."""
    channel = config.env('JOB2O_BROWSER')
    return {'channel': channel} if channel in ('chrome', 'msedge', 'chrome-beta') else {}
