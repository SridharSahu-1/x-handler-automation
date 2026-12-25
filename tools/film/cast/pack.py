import json,wave,array
def loud(p):
    w=wave.open(p); x=array.array("h",w.readframes(w.getnframes())); n=w.getframerate()//100; e=[(sum(v*v for v in x[i:i+n])/n)**.5 for i in range(0,len(x)-n,n)]; t=sorted(e)[int(len(e)*.93)]; return [min(1,v/t) for v in e]
P=json.load(open("shot/plan.json")); P["lips"]=json.load(open("../upi/lips.json"))[:len(P["lines"])]; P["loud"]=[loud(f"shot/line{i}.wav") for i in range(len(P["lines"]))]; json.dump(P,open("shot/data.json","w"))
