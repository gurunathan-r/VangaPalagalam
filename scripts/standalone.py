"""Produce a clickable single-file solo edition with its original GLBs and textures."""
import base64, json, pathlib, re, sys

dist = pathlib.Path('dist')
output = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('vanga Palaguvom.html')
models = dist / 'models'
payload = {'catalog': json.loads((models / 'catalog.json').read_text()), 'files': {}}

for p in models.rglob('*'):
    if p.suffix.lower() not in ('.png', '.glb'):
        continue
    mime = 'image/png' if p.suffix.lower() == '.png' else 'model/gltf-binary'
    payload['files']['/' + p.relative_to(dist).as_posix()] = (
        'data:' + mime + ';base64,' + base64.b64encode(p.read_bytes()).decode()
    )

html = (dist / 'index.html').read_text()
js_match = re.search(r'<script[^>]*type="module"[^>]*src="([^"]+)"', html)
if not js_match:
    raise SystemExit('Could not find module entry script in dist/index.html')
js_path = dist / js_match.group(1).lstrip('/')
js = js_path.read_text().replace('</script', '<\\/script')

for audio in (dist / 'assets').glob('*.mp3'):
    url = '/' + audio.relative_to(dist).as_posix()
    if url in js:
        js = js.replace(url, 'data:audio/mpeg;base64,' + base64.b64encode(audio.read_bytes()).decode())

css_chunks = []
for href in re.findall(r'<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"', html):
    if href.startswith(('http://', 'https://', '//')):
        continue
    css_chunks.append((dist / href.lstrip('/')).read_text())
css = '\n'.join(css_chunks)

html = re.sub(r'<script[^>]*type="module"[^>]*></script>', '', html)
replaced_css = False
def inline_css(match):
    global replaced_css
    if match.group(1).startswith(('http://', 'https://', '//')):
        return match.group(0)
    if replaced_css:
        return ''
    replaced_css = True
    return '<style>' + css + '</style>'

html = re.sub(r'<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>', inline_css, html)
html = html.replace(
    '</body>',
    '<script>window.LINDEN=' + json.dumps(payload) + '</script><script type="module">' + js + '</script></body>',
)
output.write_text(html)
print(f'Wrote {output} ({output.stat().st_size:,} bytes)')
