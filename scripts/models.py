"""Cache Kenney's CC0 model packs locally and index the original GLBs."""
import json, pathlib, re, shutil, tempfile, urllib.request, zipfile
root = pathlib.Path(__file__).resolve().parents[1] / 'public' / 'models'
packs = {
 'city': 'https://kenney.nl/media/pages/assets/city-kit-suburban/2c871b7af2-1745479373/kenney_city-kit-suburban_20.zip',
 'home': 'https://kenney.nl/media/pages/assets/furniture-kit/440e0608a4-1677580847/kenney_furniture-kit.zip',
 'park': 'https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip'
}
root.mkdir(parents=True,exist_ok=True)
catalog = {}
for pack,url in packs.items():
    dest = root/pack
    if not list(dest.rglob('*.glb')):
        with tempfile.TemporaryDirectory() as tmp:
            archive = pathlib.Path(tmp)/'pack.zip'
            with urllib.request.urlopen(url, timeout=30) as response, archive.open('wb') as f:
                shutil.copyfileobj(response,f)
            with zipfile.ZipFile(archive) as bundle:
                for entry in bundle.infolist():
                    p = pathlib.PurePosixPath(entry.filename)
                    if p.is_absolute() or '..' in p.parts or entry.is_dir(): continue
                    if p.suffix.lower() not in {'.glb','.gltf','.bin','.png','.jpg','.txt'}: continue
                    target = dest/p
                    target.parent.mkdir(parents=True,exist_ok=True)
                    with bundle.open(entry) as src,target.open('wb') as out: shutil.copyfileobj(src,out)
    catalog[pack] = {re.sub('[^a-z0-9]','',p.stem.lower()):'/models/'+p.relative_to(root).as_posix() for p in sorted(dest.rglob('*')) if p.suffix.lower() in {'.glb','.gltf'}}
    if not catalog[pack]: raise ValueError(f'No glTF files in {pack}')
(root/'catalog.json').write_text(json.dumps(catalog))
