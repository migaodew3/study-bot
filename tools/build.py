# Rebuild index.html after editing anything in src/: inlines the file reader, the question generator and their styles,
# then bumps the offline cache version so visitors get the update.
import re, os, hashlib
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P=lambda *x: os.path.join(ROOT,*x)
s=open(P('index.html')).read()
def inline(sid,code):
    global s
    pat=re.compile(r'<script id="%s">.*?</script>'%sid,re.S); assert pat.search(s),sid
    s=pat.sub(lambda m:'<script id="%s">'%sid+code.replace('</script','<\\/script')+'</script>',s,count=1)
inline('sbfile',open(P('src','sbfile.js')).read())
inline('sbgen',open(P('src','sbgen.js')).read())
css=open(P('src','fz.css')).read()
s=re.sub(r'/\* FZ-START \*/.*?/\* FZ-END \*/',lambda m:'/* FZ-START */'+css+'/* FZ-END */',s,count=1,flags=re.S)
open(P('index.html'),'w').write(s)
v=hashlib.sha1(s.encode()).hexdigest()[:8]; w=open(P('sw.js')).read()
w=re.sub(r'const V="study-bot-[^"]*"','const V="study-bot-%s"'%v,w); open(P('sw.js'),'w').write(w)
print('built',len(s),'cache',v)
