"""Produce a clickable single-file solo edition with its original GLBs and textures."""
import base64,json,pathlib,re
dist=pathlib.Path('dist')
models=dist/'models'
payload={'catalog':json.loads((models/'catalog.json').read_text()),'files':{}}
for p in models.rglob('*'):
    if p.suffix.lower() not in ('.png','.glb'): continue
    mime='image/png' if p.suffix=='.png' else 'model/gltf-binary'
    payload['files']['/'+p.relative_to(dist).as_posix()]='data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode()
html=(dist/'index.html').read_text()
js=next((dist/'assets').glob('*.js')).read_text().replace('</script','<\\/script')
for audio in (dist/'assets').glob('*.mp3'):
    url='/'+audio.relative_to(dist).as_posix()
    if url in js:
        js=js.replace(url,'data:audio/mpeg;base64,'+base64.b64encode(audio.read_bytes()).decode())
css=next((dist/'assets').glob('*.css')).read_text()
html=re.sub(r'<script type="module"[^>]*></script>','',html)
html=re.sub(r'<link rel="stylesheet"[^>]*>',lambda m:'<style>'+css+'</style>',html)
html=html.replace('</body>','<script>window.LINDEN='+json.dumps(payload)+'</script><script type="module">'+js+'</script></body>')
pathlib.Path('vanga Palaguvom.html').write_text(html)
