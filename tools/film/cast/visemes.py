"""Mouth shapes from the words themselves: finds where each Hindi sound sits in the recording. python visemes.py <folder with plan.json, line*.wav> -> visemes.json"""
import sys,json,numpy as np
from kokoro_onnx.tokenizer import Tokenizer
T=Tokenizer()
#            kind, open, stretch, pucker, press ; usual seconds
S={"a":("v",.95,.15,0,0),"ʌ":("v",.60,.1,0,0),"ɛ":("v",.62,.45,0,0),"æ":("v",.7,.45,0,0),"e":("v",.45,.6,0,0),"i":("v",.20,.85,0,0),"ɪ":("v",.24,.6,0,0),"o":("v",.50,0,.75,0),"ɔ":("v",.62,0,.55,0),"u":("v",.18,0,1,0),"ʊ":("v",.25,0,.8,0),"ə":("v",.40,.1,0,0),"ɐ":("v",.5,.1,0,0),
"m":("n",0,0,0,1),"b":("s",0,0,0,1),"p":("s",0,0,0,1),"n":("n",.16,.2,0,0),"ɳ":("n",.2,.1,0,0),"ŋ":("n",.25,.1,0,0),"s":("f",.06,.55,0,0),"ʃ":("f",.10,0,.6,0),"z":("f",.06,.5,0,0),"f":("f",.05,.2,0,.5),"ʋ":("l",.08,.1,.2,.4),"v":("l",.08,.1,.2,.4),"h":("f",.45,.1,0,0),
"k":("s",.25,.1,0,0),"ɡ":("s",.25,.1,0,0),"t":("s",.14,.25,0,0),"d":("s",.14,.25,0,0),"ʈ":("s",.18,.15,0,0),"ɖ":("s",.18,.15,0,0),"c":("s",.10,.2,.35,0),"ɟ":("s",.10,.2,.35,0),"r":("l",.28,.1,0,0),"ɾ":("l",.28,.1,0,0),"ɽ":("l",.3,.1,0,0),"l":("l",.30,.2,0,0),"j":("l",.18,.7,0,0),"w":("l",.12,0,.9,0)}
WANT={"v":(.85,.12),"n":(.55,.05),"s":(.12,.15),"f":(.35,.75),"l":(.65,.12),"_":(.0,.2)}; DUR={"v":.095,"n":.065,"s":.075,"f":.09,"l":.05,"_":.09}
def find(say,x,r):
    """[[from, to, open, stretch, pucker, press], …] for one spoken line, and the sounds as text."""
    h=r//100; n=len(x)//h; F=x[:n*h].reshape(n,h); E=np.sqrt((F**2).mean(1)); E=np.clip(np.log10(E/np.quantile(E,.95)+1e-4)/1.6+1,0,1)
    d=np.diff(F,axis=1); H=np.clip((d**2).mean(1)/((F**2).mean(1)+1e-7)/.35,0,1)
    seq=[("_",0)]
    for w in T.phonemize(say,"hi"):
        if w in S: seq.append((w,1.0))
        elif w=="ː" and len(seq)>1: seq[-1]=(seq[-1][0],1.75)
        elif w in",.!?;:।": seq.append(("_",1))
    seq.append(("_",0)); m=len(seq); INF=1e9; C=np.full((m+1,n+1),INF); B=np.zeros((m+1,n+1),int); C[0,0]=0
    for a,(p,ln) in enumerate(seq):
        k=S[p][0] if p!="_" else "_"; we,wh=WANT[k]; fc=np.r_[0,np.cumsum(3*(E-we)**2+1.2*(H-wh)**2)]; usual=DUR[k]*max(ln,.6)*100; lo=0 if p=="_" else 2
        for t in range(n+1):
            q=np.arange(max(0,t-45),t-lo+1)
            if len(q)==0: continue
            du=t-q; pen=0*du if p=="_" else .55*np.log(np.maximum(du,1)/usual)**2; c=C[a,q]+fc[t]-fc[q]+pen; b=int(np.argmin(c)); C[a+1,t]=c[b]; B[a+1,t]=q[b]
    if C[m,n]>=INF: return [],""      # more sounds than the recording has room for: the loudness still moves the jaw
    t=n; seg=[]
    for a in range(m,0,-1): q=B[a,t]; seg.append((q/100,t/100,seq[a-1][0])); t=q
    seg=[s for s in seg[::-1] if s[1]>s[0]]; return [[a,b,*(S[p][1:] if p!="_" else (0,0,0,.4))] for a,b,p in seg]," ".join(f"{a:.2f}{p}" for a,b,p in seg)
if __name__=="__main__":
    import soundfile as sf
    D=sys.argv[1]; P=json.load(open(D+"/plan.json")); out=[]
    for i,l in enumerate(P["lines"]): v,s_=find(l["say"],*sf.read(f"{D}/line{i}.wav")); out.append(v); print(l["cap"],"\n ",s_)
    json.dump(out,open(D+"/visemes.json","w"))
