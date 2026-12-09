import re
src='/home/claude/out/chat-ia-chromebook.html'
s=open(src).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)>=1, a[:60]
    s=s.replace(a,b,cnt)
rep('let status = "idle";','let brSysOverride = null, brLastAnswer = "";\nconst EMBED = window.parent !== window && /[?&]embed\\b/.test(location.search);\nlet status = "idle";')
rep('function systemText() {\n','function systemText() {\n  if (brSysOverride !== null) return brSysOverride;\n')
rep('const lastAnswer = () => {\n','const lastAnswer = () => {\n  if (EMBED && brLastAnswer) return brLastAnswer;\n')
e=open('embed.js').read()
e=e.replace('const EMBED = window.parent !== window && /[?&]embed\\b/.test(location.search);\nlet brSysOverride = null, brLastAnswer = "";\n','')
assert 'let brSysOverride' not in e
rep('/* ---------- arranque ---------- */\n(async function boot() {', e+'\n/* ---------- arranque ---------- */\n(async function boot() {')
# en embed no abrir el panel lateral
rep('  toggleSettings(window.innerWidth > 900);\n','  if (!EMBED) toggleSettings(window.innerWidth > 900);\n')
open('/home/claude/out/chatia.html','w').write(s)
print(len(s))
