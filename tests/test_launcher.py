import importlib.util
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('installer', Path(__file__).resolve().parents[1] / 'scripts/install-launcher.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class LauncherTests(unittest.TestCase):
    def test_install_validate_and_uninstall(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / 'viewer with spaces'
            (root / 'dist').mkdir(parents=True)
            (root / 'dist/index.html').write_text('built')
            target = installer.install(root, Path(temporary) / 'data')
            content = target.read_text()
            self.assertIn('Terminal=true', content)
            self.assertIn('Exec=python3 "', content)
            self.assertIn('Icon=', content)
            self.assertNotIn('MimeType=', content)  # No unimplemented file-open association.
            if shutil.which('desktop-file-validate'):
                subprocess.run(['desktop-file-validate', str(target)], check=True, capture_output=True)
            env = dict(os.environ, XDG_DATA_HOME=str(Path(temporary) / 'data'))
            subprocess.run(['python3', str(Path(installer.__file__)), '--uninstall'], env=env, check=True, capture_output=True)
            self.assertFalse(target.exists())

    def test_exec_quoting_and_missing_assets(self):
        self.assertEqual(installer.exec_argument('/tmp/a % b'), '"/tmp/a %% b"')
        self.assertEqual(installer.exec_argument('/tmp/a"$'), '"/tmp/a\\\\"\\\\$"')
        with tempfile.TemporaryDirectory() as temporary:
            with self.assertRaises(ValueError):
                installer.install(Path(temporary) / 'missing', Path(temporary) / 'data')
