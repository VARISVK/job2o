import tempfile
from pathlib import Path
from unittest import mock

from job2o import config


def temp_home(test):
    """Point the data folder at a temp dir for one test case."""
    tmp = tempfile.TemporaryDirectory()
    test.addCleanup(tmp.cleanup)
    patcher = mock.patch.object(config, 'DATA', Path(tmp.name))
    patcher.start()
    test.addCleanup(patcher.stop)
    env = mock.patch.dict('os.environ', {'OPENAI_API_KEY': ''})
    env.start()
    test.addCleanup(env.stop)
    return Path(tmp.name)
