import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from default_themes import ROOT, prepare, files


class ThemePackages(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.themes = self.root / 'public/default-files/themes'
        self.cache = self.root / '.theme-cache'
        self.lock = self.root / 'themes.lock.json'
        shutil.copy(ROOT / self.lock.name, self.lock)

    def test_clean_install_and_offline(self):
        def fetch(url, path):
            shutil.copy(ROOT / '.theme-cache' / path.name, path)
        with patch('default_themes.download', side_effect=fetch) as fetcher:
            prepare(self.root)
            self.assertEqual(fetcher.call_count, 4)
            expected = files(self.themes)
            shutil.rmtree(self.themes)
            prepare(self.root, offline=True)
            self.assertEqual(files(self.themes), expected)
            self.assertEqual(fetcher.call_count, 4)
            bundled = self.root / 'bundled'
            shutil.copytree(self.themes, bundled)
            prepare(self.root, offline=True, check=bundled)
            (bundled / 'notes/config.json').unlink()
            with self.assertRaisesRegex(ValueError, 'stale'):
                prepare(self.root, offline=True, check=bundled)

    def test_failures_preserve_previous_tree(self):
        shutil.copytree(ROOT / '.theme-cache', self.cache)
        prepare(self.root, offline=True)
        previous = files(self.themes)
        archive = next(self.cache.glob('simple-*.zip'))
        archive.write_bytes(b'broken')
        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            prepare(self.root)
        archive.unlink()
        with self.assertRaises(FileNotFoundError):
            prepare(self.root, offline=True)
        with patch('default_themes.download', side_effect=OSError('network')):
            with self.assertRaises(OSError):
                prepare(self.root)
        with patch('default_themes.download', side_effect=lambda url, path: path.write_bytes(b'bad')):
            with self.assertRaisesRegex(ValueError, 'SHA-256'):
                prepare(self.root)
        self.assertFalse(archive.exists())
        pins = json.loads(self.lock.read_text())
        del pins['simple']
        self.lock.write_text(json.dumps(pins))
        with self.assertRaises(ValueError):
            prepare(self.root)
        self.assertEqual(files(self.themes), previous)


if __name__ == '__main__':
    unittest.main()
