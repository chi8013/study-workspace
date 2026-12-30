import csv,re,json
from pathlib import Path
lex={};pool=[];phrases=[]
with open('data/lex-source.csv',encoding='utf8') as f:
 for r in csv.DictReader(f):
    w=r['word']
    if not re.fullmatch("[A-Za-z]+(?:[ '-][A-Za-z]+){0,4}",w):continue
    key=w.lower()
    if key!=w and key in lex:continue
    cn=r['translation'].replace('\\r','').split('\\n')[0].strip()
    if not re.search('[一-龥]',cn):continue
    freq=int(r['bnc'] or 0) or int(r['frq'] or 0)
    if ' ' in key or freq or r['tag'] or r['oxford']=='1' or r['collins'] or r['exchange']:
        lex[key]=[cn[:95],r['phonetic'][:65]]
    if w!=key or '[' in cn or len(cn)>60:continue
    if ' ' in w and r['tag'] and len(cn)<36:phrases.append(w)
    if freq and r['oxford']=='1' and r['tag'] and re.fullmatch('[a-z]{3,}',w):
        pool.append((freq,key))
for k,v in {'a':'一个','the':'这，那个（定冠词）','take turns':'轮流','looking after':'照料，照顾','came across':'偶然遇到','on the way to':'在去……的路上','made a habit of':'养成了……的习惯','put my notes away':'把笔记收起来','my native language':'我的母语','handwritten':'手写的','library':'图书馆，藏书','there':'在那里','was':'是（be 的过去式）','were':'是（be 的过去式）','had':'有（have 的过去式或过去分词）'}.items():
 lex[k]=[v,lex.get(k,['',''])[1]]
words=list(dict.fromkeys(k for _,k in sorted(pool)))[:1500]
assert len(words)==1500
def save(f,x):Path('ui/'+f).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')),encoding='utf8')
Path('ui/dict').mkdir(exist_ok=True)
for ch in 'abcdefghijklmnopqrstuvwxyz':
 save('dict/'+ch+'.json',{k:v for k,v in lex.items() if k.startswith(ch)})
Path('ui/words.js').write_text('const commonWords='+json.dumps([[w,*lex[w]] for w in words],ensure_ascii=False),encoding='utf8')
print(len(words),len(lex),words[:25])
