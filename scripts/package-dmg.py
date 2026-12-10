"""Build a branded DMG and verify its Finder layout after a read-only remount."""

import argparse
import json
import os
import plistlib
import subprocess
import tempfile
from pathlib import Path

from ds_store import DSStore
from mac_alias import Alias
import dmgbuild


APP_NAME = 'Gridea for ARM64.app'
BACKGROUND = Path(__file__).resolve().parent / 'assets/dmg-background.png'
ICON_LOCATIONS = {APP_NAME: (194, 265), 'Applications': (526, 265)}


def package_metadata(app):
    return json.loads((app / 'Contents/Resources/app/package.json').read_text(encoding='utf-8'))


def verify_layout(mount):
    image = mount / '.background.png'
    if image.read_bytes() != BACKGROUND.read_bytes():
        raise ValueError('The mounted DMG does not contain the approved background')

    volume = plistlib.loads(subprocess.check_output(['diskutil', 'info', '-plist', str(mount)]))
    with DSStore.open(str(mount / '.DS_Store'), 'r') as store:
        icon_view = store['.']['icvp']
        if icon_view['backgroundType'] != 2:
            raise ValueError('Finder is not configured to use a background image')
        alias = Alias.from_bytes(icon_view['backgroundImageAlias'])
        _, bookmark = store['.']['pBBk'].tocs[0]
        image_id = image.stat().st_ino
        if (
            alias.target.filename != image.name
            or alias.target.cnid != image_id
            or bookmark[0x1005][-1] != image_id
            or bookmark[0x2011].lower() != volume['VolumeUUID'].lower()
        ):
            raise ValueError('Finder background references a different file or volume')
        for name, location in ICON_LOCATIONS.items():
            if store[name]['Iloc'] != location:
                raise ValueError(f'Finder icon location does not match the layout: {name}')


def verify_image(image, mount, source_metadata):
    subprocess.run([
        'diskutil', 'image', 'attach', '--readOnly', '--mountOptions', 'nobrowse',
        '--mountPoint', str(mount), str(image),
    ], check=True)
    try:
        verify_layout(mount)
        if (mount / 'Applications').readlink() != Path('/Applications'):
            raise ValueError('The DMG must include a shortcut to /Applications')
        app = mount / APP_NAME
        if package_metadata(app) != source_metadata:
            raise ValueError('The DMG contains unexpected application metadata')
        subprocess.run(['codesign', '--verify', '--deep', '--strict', str(app)], check=True)
    finally:
        subprocess.run(['diskutil', 'eject', str(mount)], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True, help='Destination .dmg file')
    args = parser.parse_args()
    app = args.app.resolve()
    output = args.output.resolve()
    if app.name != APP_NAME or not app.is_dir():
        parser.error(f'--app must point to the packaged {APP_NAME}')
    if output.suffix.lower() != '.dmg':
        parser.error('--output must have a .dmg extension')

    metadata = package_metadata(app)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.gridea-dmg-', dir=output.parent) as directory:
        temporary = Path(directory)
        image = temporary / output.name
        dmgbuild.build_dmg(str(image), app.stem, settings={
            'files': [str(app)],
            'symlinks': {'Applications': '/Applications'},
            'background': str(BACKGROUND),
            'format': 'UDZO',
            'window_rect': ((160, 140), (720, 420)),
            'icon_size': 98,
            'text_size': 13,
            'icon_locations': ICON_LOCATIONS,
        })
        mount = temporary / 'mounted'
        mount.mkdir()
        verify_image(image, mount, metadata)
        os.replace(image, output)
    print(f'Verified DMG background and signed App: {output}')


if __name__ == '__main__':
    main()
