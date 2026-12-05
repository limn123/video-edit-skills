# 逐个音效量“听不听得见”：音效响的那 0.25 秒里，音效 vs 同时段人声的 RMS 差（全频 + 2–8kHz 高频）
import json,os,subprocess,sys,numpy as np
SR=48000
def load(p):
    r=subprocess.run(["ffmpeg","-v","error","-i",p,"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout
    return np.frombuffer(r,np.float32).astype(np.float64)
# python sfx_audit.py [cues.json] [音效目录，默认 sfx_real；声仓导出的用 sfx]   在工作素材目录里跑（要有 voice.wav）
SD=sys.argv[2] if len(sys.argv)>2 else 'sfx_real'
voice=load('voice.wav'); cues=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'cues.json'))
smap=json.load(open(os.path.join(SD,'sfx_map.json'),encoding='utf-8'))
fr=voice[:len(voice)//4800*4800].reshape(-1,4800); vr=np.sqrt((fr**2).mean(1)); vref=np.percentile(vr[vr>vr.max()*0.05],90)
def db(v): return 10**(v/20)
def tgt(nm):
    if any(k in nm for k in ("hit","slam","impact","end")): return -2.5
    if any(k in nm for k in ("whoosh","swish","sw_small","sweep")): return -4.0
    return -5.5
def hp(x):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X[(f<2000)|(f>8000)]=0; return np.fft.irfft(X,len(x))
rows=[]
for c in cues:
    t,nm=c[0],c[1]; g=c[2] if len(c)>2 else 0
    m=smap[nm]; x=load(os.path.join(SD,m['file']))
    ab=np.abs(x); on=int(np.argmax(ab>ab.max()*db(-36))); x=x[max(0,on-240):][:int(m['max']*SR)]
    pk=int(np.argmax(np.abs(x))) if m.get('align')=='peak' else 0
    x=x/(np.abs(x).max()+1e-9)
    w=int(0.1*SR); k=max(1,len(x)//w); xr=np.sqrt((x[:k*w].reshape(k,w)**2).mean(1)).max() if len(x)>=w else np.sqrt((x**2).mean())
    x=x*vref*db(m.get('tgt',tgt(nm))+g)/(xr+1e-12)
    # 取音效最响的 0.25 秒
    L=int(0.25*SR); e=np.convolve(x**2,np.ones(L),'valid') if len(x)>L else np.array([np.sum(x**2)])
    j=int(np.argmax(e)); seg=x[j:j+L]
    i0=int(max(0,t-pk/SR)*SR)+j; v=voice[i0:i0+len(seg)]
    if len(v)<len(seg): v=np.pad(v,(0,len(seg)-len(v)))
    r=lambda a: 20*np.log10(np.sqrt(np.mean(a**2))+1e-9)
    rows.append((t,nm,r(seg)-r(v),r(hp(seg))-r(hp(v)), r(v)-20*np.log10(vref)))
for t,nm,d,dh,vl in sorted(rows,key=lambda z:max(z[2],z[3])):
    flag='  ← 被盖住' if max(d,dh)<3 else ''
    print(f"{t:7.2f} {nm:12s} 全频 {d:+6.1f} dB  高频 {dh:+6.1f} dB  当时人声 {vl:+5.1f}{flag}")
# --fix：被盖住（<3 dB）的那一处在 cues 第三项补增益，补到约 +5 dB，单处最多 +9 dB；补满还不够的提示换更亮的声音
if '--fix' in sys.argv:
    need={round(t,3):max(d,dh) for t,nm,d,dh,vl in rows}
    out=[]; nfix=0; still=[]
    for c in cues:
        t,nm=c[0],c[1]; g=c[2] if len(c)>2 else 0
        m=need[round(t,3)]
        if m<3:
            add=min(9-g,5-m) if g<9 else 0
            if add>0: g=round(g+add,1); nfix+=1
            if m+add<3: still.append(f'{t:.2f}s {nm}')
        out.append([t,nm,g] if g else [t,nm])
    json.dump(out,open(sys.argv[1],'w',encoding='utf-8'),ensure_ascii=False)
    print(f'已补增益 {nfix} 处 → {sys.argv[1]}，重新混音后再跑一遍 sfx_audit')
    if still: print('补到 +9 dB 还盖不住，换更亮的声音（cues 里加 "选": 2 或改画面描述）：', '、'.join(still))
