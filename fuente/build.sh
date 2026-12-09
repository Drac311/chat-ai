#!/bin/bash
set -e
cd /home/claude/gen/t13 && python3 patch13.py >/dev/null
cd /home/claude/lc/ui/apps/chat
LLAMA_BUILD_NUMBER=chatia npx vite build >/tmp/vbuild.log 2>&1 || { tail -30 /tmp/vbuild.log; exit 1; }
cp /home/claude/gen/t13/chatia-server.js dist/
cp /home/claude/out/chatia.html dist/
python3 - <<'P'
p='/home/claude/lc/ui/apps/chat/dist/index.html'; s=open(p).read()
if 'chatia-server.js' not in s:
    s=s.replace('<meta charset="utf-8" />','<meta charset="utf-8" />\n\t\t<script src="./chatia-server.js"></script>',1)
s=s.replace('<html lang="en">','<html lang="es">')
open(p,'w').write(s)
P
echo built
