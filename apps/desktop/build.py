import os,pathlib,subprocess as sp,sys,plistlib,hashlib,shutil,urllib.request,tempfile
from PIL import Image
arch=sys.argv[1]
sha={'arm64':'bda657a77c074ee0c6a0e5d5f6de17918d7cf959306b454f6fadb07a08588883','x64':'d7535e64ad54efcf0fae84d7fea4c2ee4727eec99c78d2a5acc695285cb0a9f0'}[arch]
dst=pathlib.Path('artifacts').resolve();dst.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as td:
 d=pathlib.Path(td)
 path=os.environ.get('ELECTRON_ZIP')
 if not path:path=urllib.request.urlretrieve(f'https://github.com/electron/electron/releases/download/v39.2.7/electron-v39.2.7-darwin-{arch}.zip',d/'electron.zip')[0]
 assert hashlib.sha256(open(path,'rb').read()).hexdigest()==sha
 sp.run(['unzip','-q',path,'-d',td],check=True)
 app=d/'Jenga.app';(d/'Electron.app').rename(app)
 p=app/'Contents/Info.plist';info=plistlib.loads(p.read_bytes());print(info.get('LSMinimumSystemVersion'))
 info.update(CFBundleName='Jenga',CFBundleDisplayName='Jenga',CFBundleIdentifier='studio.dschkn.jenga',CFBundleShortVersionString='1.1.1',CFBundleVersion='4',CFBundleIconFile='jenga.icns')
 p.write_bytes(plistlib.dumps(info))
 r=app/'Contents/Resources';(r/'default_app.asar').unlink(missing_ok=True)
 (r/'electron.icns').unlink(missing_ok=True)
 Image.open('dist/dock.png').save(r/'jenga.icns')
 a=r/'app';a.mkdir();shutil.copy('apps/desktop/main.cjs',a);(a/'package.json').write_text('{"name":"jenga","version":"1.1.1","main":"main.cjs"}')
 runtime=r/'demo'
 for folder in ['dist','db','apps/api','node_modules/@electric-sql/pglite']:
  shutil.copytree(folder,runtime/folder)
 (runtime/'package.json').write_text('{"type":"module","private":true}')
 if sys.platform=='darwin':sp.run(['codesign','--force','--deep','--sign','-',app],check=True)
 else:sp.run(['rcodesign','sign',app],check=True)
 target=dst/('Jenga-1.1.1-Web-Mac-'+arch+'.zip');target.unlink(missing_ok=True)
 sp.run(['zip','-q','-y','-r',target,'Jenga.app','LICENSE','LICENSES.chromium.html'],cwd=td,check=True)
