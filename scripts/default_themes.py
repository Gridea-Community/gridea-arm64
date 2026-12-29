"""Materialize only the pinned release archives. Never runs in the desktop app."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://github.com/Gridea-Community/gridea-arm64-themes/releases/download'
NAMES = {'fly', 'notes', 'paper', 'simple'}


def download(url, dest):
    subprocess.run(['curl', '-q', '-fsSL', '--proto', '=https', '--retry', '2',
                    '--max-time', '90', '--max-filesize', '16777216', '-o', str(dest), url], check=True)


def unpack(folder, slug, pin, cache, offline):
    version, digest = pin['version'], pin['sha256']
    if not re.fullmatch(r'\d+\.\d+\.\d+-arm64(?:\.\d+)?', version) or not re.fullmatch('[0-9a-f]{64}', digest):
        raise ValueError(f'Invalid lock entry for {slug}')
    tag = f'{slug}-v{version}'
    target = cache / f'{tag}.zip'
    if target.is_symlink():
        raise ValueError(f'Unexpected symlink: {target}')
    fresh = not target.exists()
    source = folder.parent / target.name if fresh else target
    if fresh:
        if offline:
            raise FileNotFoundError(f'Offline cache missing {target}')
        print(f'Downloading {tag}', flush=True)
        download(f'{BASE}/{tag}/{target.name}', source)
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'SHA-256 mismatch: {source}. Remove any invalid cache file and retry.')
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if sum(i.file_size for i in archive.infolist()) > 32 * 1024 * 1024:
            raise ValueError(f'Oversized theme: {tag}')
        for entry in archive.infolist():
            parts = entry.filename.rstrip('/').split('/')
            if (parts[0] != slug or any(x in ('', '.', '..') for x in parts)
                    or '\\' in entry.filename or stat.S_ISLNK(entry.external_attr >> 16)):
                raise ValueError(f'Unsafe archive entry: {entry.filename}')
            if not entry.is_dir():
                path = folder.joinpath(*parts)
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open('xb') as out:
                    out.write(archive.read(entry))
    theme = folder / slug
    config = json.loads((theme / 'config.json').read_text())
    if config['name'] != slug.title() or config['version'] != version:
        raise ValueError(f'Unexpected theme metadata: {tag}')
    for item in ['templates/index.ejs', 'templates/post.ejs', 'templates/category.ejs',
                 'templates/categories.ejs', 'assets/styles/main.less', 'style-override.js']:
        if not (theme / item).is_file():
            raise ValueError(f'{tag} missing {item}')
    if fresh:
        source.replace(target)


def files(folder):
    result = {}
    if folder.is_symlink():
        raise ValueError(f'Unexpected symlink: {folder}')
    for path in folder.rglob('*'):
        if path.is_symlink():
            raise ValueError(f'Unexpected symlink: {path}')
        if path.is_file():
            result[path.relative_to(folder)] = path.read_bytes()
    return result


def prepare(root=ROOT, offline=False, check=None):
    pins = json.loads((root / 'themes.lock.json').read_text())
    if set(pins) != NAMES:
        raise ValueError('Expected exactly fly, notes, paper and simple')
    cache = root / '.theme-cache'
    cache.mkdir(exist_ok=True)
    target = root / 'public/default-files/themes'
    with tempfile.TemporaryDirectory(dir=cache) as temp:
        staged = Path(temp) / 'themes'
        for slug, pin in pins.items():
            unpack(staged, slug, pin, cache, offline)
        expected = files(staged)
        if check is not None and files(check) != expected:
            raise ValueError(f'Incomplete or stale themes in {check}. Rebuild before packaging.')
        if files(target) != expected:
            if check is not None:
                raise ValueError('Generated themes changed. Rebuild before packaging.')
            target.parent.mkdir(parents=True, exist_ok=True)
            previous = Path(temp) / 'previous'
            if target.exists():
                target.rename(previous)
            try:
                staged.rename(target)
            except OSError:
                if previous.exists():
                    previous.rename(target)
                raise
    print('Verified locked themes: ' + ', '.join(pins))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    prepare(offline=args.offline or os.getenv('GRIDEA_THEMES_OFFLINE') == '1')
