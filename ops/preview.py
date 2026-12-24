from pathlib import Path
import re
from localize import english
root=Path(__file__).resolve().parents[1]
files={'web/'+n:(root/'web'/n).read_bytes() for n in ['players.html','players.css','players.js','guide.json','players-items.json']}
files.update(english(files))
def read(name):
    return files['web/'+name].decode()
(root/'dist').mkdir(exist_ok=True)
for en in [False,True]:
    prefix='players-en' if en else 'players'
    html=read(prefix+'.html').replace('<head>',"""<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">""")
    html=re.sub('<link rel="stylesheet".*?>','<style>'+read('players.css')+'</style>',html)
    html=re.sub('<script src=.*?</script>','',html)
    js=read(prefix+'.js').replace('if(validTarget) activate()', 'if(false) activate()')
    for asset in (['items-en.json','guide-en.json'] if en else ['players-items.json','guide.json']):
        js=js.replace('await fetch(new URL("'+asset+'", assets))','({ok:true,json:async()=>('+read(asset)+')})')
    js=js.replace('"players-en.html":"players.html"','"demo.html":"GM演示.html"')
    mock=(root/'tests/preview.js').read_text()
    if en:
        mock=mock.replace('离线演示 · 所有数据均为模拟，无法操作游戏','Offline demo · Simulated data only').replace('模拟世界','Demo World').replace('家庭世界','Demo').replace('离线演示不会发送游戏指令','Offline demo. No commands sent.')
    html=html.replace('</body>','<script>'+js+'\n'+mock+'</script></body>')
    (root/'dist'/('demo.html' if en else 'GM演示.html')).write_text(html)
