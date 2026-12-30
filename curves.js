/* Polynomial graph comparison. Coefficients are ordered from constant upwards. */
const CurveMath = (() => {
  'use strict';
  const abs=Math.abs, EPS=Number.EPSILON;
  const fail=message=>{throw new Error(message)};
  function trim(p) {
    while(p.length>1 && p.at(-1)===0) p.pop();
    if(!p.every(Number.isFinite)) fail('Values are too large to plot.');
    return p;
  }
  const at=(p,x)=>p.reduceRight((s,a)=>s*x+a,0);
  const derivative=p=>p.length===1?[0]:p.slice(1).map((a,i)=>a*(i+1));
  const difference=(p,q)=>trim(Array.from({length:Math.max(p.length,q.length)},(_,i)=>{
    const a=p[i]||0,b=q[i]||0;
    return abs(a-b)<=8*EPS*(abs(a)+abs(b))?0:a-b;
  }));
  function compose(p,q) {
    return p.reduceRight((r,a)=>{
      const t=Array(r.length+q.length-1).fill(0);
      r.forEach((b,i)=>q.forEach((c,j)=>t[i+j]+=b*c));
      t[0]+=a;
      return trim(t);
    },[0]);
  }
  // Expand only sums, products, constant quotients and small integer powers.
  // A term x^m y^n has key m+16*n. No code evaluation is used.
  function parse(source,dependent='y',index=0) {
    const s=source.toLowerCase().replace(/\s+/g,'').replace(/[−–—]/g,'-')
      .replace(/[×·⋅]/g,'*').replace(/÷/g,'/').replace(/²/g,'^2').replace(/³/g,'^3')
      .replace(/\*\*/g,'^').replace(/pi/g,'π');
    if(!s||s.length>180) fail('Enter a shorter equation.');
    const tokens=s.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|./g);
    const scalar=(a,k=0)=>new Map(a?[[k,a]]:[]);
    function constant(a) {
      if(a.size>1 || (a.size && !a.has(0))) fail('Use a constant divisor or exponent.');
      return a.get(0)||0;
    }
    function add(a,b,sign=1) {
      const out=new Map(a);
      for(const [k,v] of b) {
        const u=out.get(k)||0, n=u+sign*v;
        if(abs(n)<=8*EPS*(abs(u)+abs(v))) out.delete(k);
        else out.set(k,n);
      }
      return out;
    }
    function mul(a,b) {
      let out=new Map();
      for(const [i,u] of a) for(const [j,v] of b) {
        if(i%16+j%16>9||i+j>=160) fail('Use powers up to 3.');
        out=add(out,scalar(u*v,i+j));
      }
      return out;
    }
    let pos=0;
    const take=t=>tokens[pos]===t && (++pos>0);
    function atom() {
      const t=tokens[pos++];
      if(t==='(') {
        const x=sum();
        if(!take(')') && pos<tokens.length) fail('Check the brackets.');
        return x;
      }
      if(t==='x'||t==='y') return scalar(1,t==='x'?1:16);
      if(t==='π'||t==='e') return scalar(t==='π'?Math.PI:Math.E);
      if(Number.isFinite(Number(t))) return scalar(Number(t));
      fail('Check the equation. Use x, y and numbers.');
    }
    function factor() {
      if(take('+'))return factor();
      if(take('-'))return mul(scalar(-1),factor());
      const a=atom();
      if(!take('^'))return a;
      const n=constant(factor());
      if(!Number.isInteger(n)||n<0||n>3) fail('Use powers from 0 to 3.');
      let v=scalar(1);
      for(let i=0;i<n;i++) v=mul(v,a);
      return v;
    }
    function product() {
      let v=factor();
      for(;;) {
        if(take('/')) {
          const d=constant(factor());
          if(!d) fail('Cannot divide by zero.');
          v=mul(v,scalar(1/d));
        } else if(take('*')||['x','y','π','e','('].includes(tokens[pos])) v=mul(v,factor());
        else return v;
      }
    }
    function sum() {
      let v=product();
      while(['+','-'].includes(tokens[pos])) {
        const sign=tokens[pos++]==='+'?1:-1;
        v=add(v,product(),sign);
      }
      return v;
    }
    const lhs=sum();
    const explicit=take('=');
    if(!explicit && /y/.test(s) && !/x/.test(s)) dependent='x';
    if(!explicit && /x/.test(s) && !/y/.test(s)) dependent='y';
    const form=explicit?add(lhs,sum(),-1):add(scalar(1,dependent==='x'?1:16),lhs,-1);
    if(pos!==tokens.length) fail('Check the signs and brackets.');
    if(explicit && (s.startsWith('x=')||s.startsWith('y='))) dependent=s[0];
    for(const axis of [dependent,dependent==='x'?'y':'x']) {
      const swap=axis==='x', key=swap?1:16, step=swap?16:1;
      if(!form.get(key))continue;
      if([...form.keys()].some(k=>k!==key && ![0,step,2*step,3*step].includes(k))) continue;
      const p=trim([0,1,2,3].map(i=>-((form.get(i*step)||0)/form.get(key))||0));
      return {p,swap,id:'ABC'[index],index};
    }
    fail('Use y = f(x) or x = f(y), up to degree 3.');
  }

  const near=(a,b)=>abs(a-b)<=2e-10*Math.max(1,abs(a),abs(b));
  const samePt=(a,b)=>near(a.x,b.x)&&near(a.y,b.y);
  const unique=xs=>xs.sort((a,b)=>a-b).filter((x,i)=>!i||!near(x,xs[i-1]));
  const zero=(p,t)=>abs(at(p,t))<=64*EPS*at(p.map(abs),abs(t));
  // Isolate real roots on monotone intervals, also testing stationary points
  // for even multiplicities. Opposite orientations can give degree nine.
  function roots(p) {
    const n=p.length-1;
    if(!n) return [];
    if(n===1) return [-p[0]/p[1]];
    if(p[0]===0) return unique([0,...roots(p.slice(1))]);
    const d=derivative(p);
    const bound=2*Math.max(...p.slice(0,n).map((c,i)=>Math.pow(abs(c/p[n]),1/(n-i))));
    if(!Number.isFinite(bound)||bound>1e30) fail('Use a smaller range of coefficients.');
    const cuts=[-bound,...roots(d).filter(x=>x>-bound&&x<bound),bound];
    const found=cuts.filter(x=>zero(p,x));
    for(let i=1;i<cuts.length;i++) {
      let a=cuts[i-1],b=cuts[i],fa=at(p,a);
      if(zero(p,a)||zero(p,b)||Math.sign(fa)===Math.sign(at(p,b)))continue;
      for(let j=0;j<175;j++) {
        const m=(a+b)/2, fm=at(p,m);
        if(m===a||m===b)break;
        if(!fm){a=b=m;break}
        if(Math.sign(fa)===Math.sign(fm)){a=m;fa=fm}else b=m;
      }
      let t=abs(at(p,a))<abs(at(p,b))?a:b;
      for(let k=0;k<3;k++){
        const next=t-at(p,t)/at(d,t);
        if(!Number.isFinite(next)||abs(at(p,next))>=abs(at(p,t)))break;
        t=next;
      }
      found.push(t);
    }
    return unique(found);
  }
  const xy=(c,t,v)=>c.swap?{x:v,y:t}:{x:t,y:v};
  const point=(c,t)=>xy(c,t,at(c.p,t));
  const param=(c,pt)=>c.swap?pt.y:pt.x;
  function intercepts(c) {
    const a=c.p.length===1&&!c.p[0]?null:roots(c.p).map(t=>xy(c,t,0));
    const b=[point(c,0)];
    return c.swap?{x:b,y:a}:{x:a,y:b};
  }
  function pair(a,b) {
    const mixed=a.swap!==b.swap;
    const u=mixed&&a.swap?b:a,v=u===a?b:a;
    const p=mixed?difference(compose(v.p,u.p),[0,1]):difference(u.p,v.p);
    // A line written in inverse form can leave a rounded constant residue.
    if(mixed && p.length===1 && u.p.length===2 && v.p.length===2 &&
       abs(p[0])<=16*EPS*(abs(v.p[0])+abs(v.p[1]*u.p[0])))p[0]=0;
    const coincident=p.length===1&&p[0]===0;
    const points=roots(p).map(t=>{
      let pt=point(u,t);
      if(zero(u.p,t))pt=xy(u,t,0);
      if(mixed) {
        // Correct both coordinates together near a poorly conditioned composition.
        for(let i=0;i<4;i++){
          const x=pt.x,y=pt.y,s=at(derivative(u.p),x),r=at(derivative(v.p),y);
          const den=1-r*s;
          if(abs(den)<1e-9)break;
          const ex=at(v.p,y)-x,ey=at(u.p,x)-y;
          const q={x:x+(ex+r*ey)/den,y:y+(ey+s*ex)/den};
          if(abs(q.y-at(u.p,q.x))+abs(q.x-at(v.p,q.y))>=abs(ex)+abs(ey))break;
          pt=q;
        }
      }
      const da=at(derivative(u.p),param(u,pt)),db=at(derivative(v.p),param(v,pt));
      return {point:pt,tangent:mixed?near(da*db,1):near(da,db)};
    });
    return {a,b,coincident,points};
  }

  // For branches sharing a tangent, compare transverse offsets as series in
  // distance along the tangent. This also orders contacts at inflection points.
  function offsets(edge) {
    const {c,t,dir}=edge, m=at(derivative(c.p),t), len=Math.hypot(1,m);
    const b=(c.p[2]||0)+3*(c.p[3]||0)*t, k=dir*(c.p[3]||0);
    const h=[0,1/len], f=[0,0,b,k], out=[];
    for(let j=2;j<=9;j++){
      const u=compose(f,h)[j]||0;
      out.push(u*dir*(c.swap?-1:1)/len);
      h.push(-dir*m*u/(len*len));
    }
    return out;
  }
  function order(a,b) {
    if(abs(a.angle-b.angle)>1e-11)return a.angle-b.angle;
    const x=offsets(a),y=offsets(b);
    for(let i=0;i<x.length;i++)if(abs(x[i]-y[i])>1e-11*Math.max(abs(x[i]),abs(y[i]),1e-20))return x[i]-y[i];
    return 0;
  }
  // Split curves at all intersections. Following the clockwise neighbour
  // of each reverse edge walks a face with its interior on the left.
  function regions(curves,pairs) {
    const verts=[],edges=[];
    const on=new Map(curves.map(c=>[c,new Set()]));
    for(const {a,b,points} of pairs)for(const {point:p} of points){
      let v=verts.find(q=>samePt(q,p));
      if(!v){v={...p,edges:[]};verts.push(v)}
      on.get(a).add(v);on.get(b).add(v);
    }
    function edge(c,from,to) {
      const t=param(c,from), end=param(c,to),dir=Math.sign(end-t);
      const d=xy(c,dir,at(derivative(c.p),t)*dir);
      let angle=Math.atan2(d.y,d.x);
      if(abs(abs(angle)-Math.PI)<1e-11)angle=Math.PI;
      const e={c,from,to,t,end,dir,angle};
      from.edges.push(e);edges.push(e);
      return e;
    }
    for(const [c,vs] of on){
      const list=[...vs].sort((a,b)=>param(c,a)-param(c,b));
      for(let i=1;i<list.length;i++){
        const e=edge(c,list[i-1],list[i]),r=edge(c,list[i],list[i-1]);
        e.rev=r;r.rev=e;
      }
    }
    for(const v of verts)v.edges.sort(order);
    const faces=[];
    for(const start of edges){
      if(start.used)continue;
      const path=[];
      let e=start,total=0,scale=0;
      const origin=start.from;
      do {
        e.used=true;path.push(e);
        const {from:a,to:b,c,t,end}=e;
        // Green's theorem: chord triangle plus the exact signed integral
        // between a cubic arc and its chord. Translate to reduce cancellation.
        const tri=((a.x-origin.x)*(b.y-origin.y)-(b.x-origin.x)*(a.y-origin.y))/2;
        const arc=(c.swap?-1:1)*(end-t)**3*((c.p[2]||0)+1.5*(c.p[3]||0)*(t+end))/6;
        total+=tri+arc;scale+=abs(tri)+abs(arc);
        const ring=b.edges;
        e=ring[(ring.indexOf(e.rev)+ring.length-1)%ring.length];
      }while(e!==start);
      if(total>scale*EPS*128)faces.push({path,area:total});
    }
    return faces.sort((f,g)=>Math.min(...f.path.map(e=>e.from.x))-Math.min(...g.path.map(e=>e.from.x)));
  }

  function analyse(curves) {
    if(!curves.length||curves.length>3)fail('Enter one to three equations.');
    const pairs=[],distinct=[];
    for(const c of curves) {
      c.axes=intercepts(c);
      let duplicate=false;
      for(const a of curves.slice(0,curves.indexOf(c))) {
        const p=pair(a,c);
        if(p.coincident)duplicate=true;
        p.faces=regions([a,c],[p]);
        p.area=p.faces.reduce((n,f)=>n+f.area,0);
        pairs.push(p);
      }
      if(!duplicate)distinct.push(c);
    }
    const faces=regions(distinct,pairs.filter(p=>distinct.includes(p.a)&&distinct.includes(p.b)));
    const pts=curves.flatMap(c=>[...c.axes.x||[],...c.axes.y||[]]).concat(pairs.flatMap(p=>p.points.map(q=>q.point)));
    if(pts.some(p=>![p.x,p.y].every(n=>Number.isFinite(n)&&abs(n)<1e25)))fail('Use smaller coefficients.');
    return {curves,pairs,faces,area:faces.reduce((n,f)=>n+f.area,0)};
  }
  return {parse,at,roots,derivative,point,param,intercepts,pair,analyse,samePt};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CurveMath;
