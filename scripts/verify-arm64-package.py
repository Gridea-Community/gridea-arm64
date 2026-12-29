import pathlib,plistlib,subprocess,argparse,json
root=pathlib.Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--app',type=pathlib.Path);args=parser.parse_args()
app=args.app or root/'release/Gridea for ARM64.app';res=app/'Contents/Resources'
p=plistlib.loads((app/'Contents/Info.plist').read_bytes())
expected=json.loads((root/'package.json').read_text())['devDependencies']['electron']
framework=app/'Contents/Frameworks/Electron Framework.framework'
assert plistlib.loads((framework/'Resources/Info.plist').read_bytes())['CFBundleVersion']==expected, 'Stale Electron runtime'
assert p['LSMinimumSystemVersion'] == '15.0', 'Expected macOS 15.0 minimum'
for binary in [res/'app/selection-menu.node', app/'Contents/MacOS/Electron', framework/'Electron Framework', *app.glob('Contents/Frameworks/*.app/Contents/MacOS/*')]:
 assert 'arm64' in subprocess.check_output(['lipo','-archs',str(binary)],text=True).split(), binary
 load_commands=subprocess.check_output(['otool','-m','-arch','arm64','-l',str(binary)],text=True)
 minimum=next(line.split()[1] for line in load_commands.splitlines() if line.strip().startswith('minos '))
 assert tuple(map(int,minimum.split('.')))[:2] <= (15,0), (binary,minimum)
assert p['CFBundleIconFile']=='gridea.icns'
assert p['CFBundleName']=='Gridea for ARM64'
assert p['CFBundleDisplayName']=='Gridea for ARM64'
for name in ['gridea.icns','electron.icns']:
 assert (res/name).read_bytes()==(root/'public/app-icons/gridea.icns').read_bytes(),name
for name in ['background.js','preload.js', 'selection-menu.node','startup.cjs','mcp-stdio.cjs', 'mcp-bridge.cjs']:
 assert (res/'app'/name).is_file(),name
assert {p.name for p in (res/'app/default-files/themes').iterdir()}=={'fly','notes','paper','simple'}
from default_themes import prepare
prepare(offline=True, check=res/'app/default-files/themes')
def theme_files(folder):
 return {f.relative_to(folder): f.read_bytes() for f in folder.rglob('*') if f.is_file() and f.name != '.DS_Store'}
assert theme_files(res/'app/default-files/themes') == theme_files(root/'public/default-files/themes'), 'Stale or incomplete bundled themes'
for name in ['sample-blog','build-patches','BUILD-PATCHES.json']:
 assert not (res/name).exists(),name
assert not (res/'app/node_modules/typescript').exists()
runtime=json.loads((res/'app/runtime-dependencies.json').read_text())
metadata=json.loads((res/'app/package.json').read_text())
assert set(metadata['dependencies'])==set(runtime)
assert 'devDependencies' not in metadata
for name in ['monaco-editor','monaco-markdown','@codemirror','ant-design-vue','vue','remixicon','@fontsource','v-emoji-picker']:
 assert not (res/'app/node_modules'/name).exists(),name
assert not list(app.rglob('.DS_Store'))
assert not (res/'default_app.asar').exists()
assert (res/'THIRD-PARTY-NOTICES.json').is_file()
architecture=subprocess.check_output(['file',str(app/'Contents/MacOS/Electron')],text=True)
assert 'arm64' in architecture and 'x86_64' not in architecture
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
print('PASS ARM64 package, signature, icon, isolated bridge, clean samples and production dependencies; build '+p['CFBundleVersion'])
