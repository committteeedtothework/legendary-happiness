from pathlib import Path
import urllib.request,json,hashlib
import os,tempfile
project=Path(__file__).resolve().parents[1]
root=Path(os.environ.get('DCSMCRAFT_ARCHIVE_FIXTURES',str(Path(tempfile.gettempdir())/'dcsmcraft-launcher-history')));root.mkdir(exist_ok=True)
cat=json.loads((project/'launcher/catalog.json').read_text())
for tag in ['v1.4.1','v2.0.0','v2.7.18']:
 r=next(r for r in cat if r['tag']==tag);p=next((p for p in r['downloads']if p['kind']=='html-zip'),next(p for p in r['downloads']if p['kind']in['html','html-zip']));file=root/(tag+'-'+p['name'])
 if not file.exists():
  h=hashlib.sha256()
  with urllib.request.urlopen(p['url'],timeout=45)as response,file.open('wb')as out:
   while True:
    b=response.read(1048576)
    if not b:break
    h.update(b);out.write(b)
  assert h.hexdigest()==p['sha256']
 print(tag,file,file.stat().st_size)
