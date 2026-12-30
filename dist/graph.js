/* Self-contained comparison mode. The ordinary calculator keeps its LCD and state. */
const GraphPanel=(()=>{
  'use strict';
  const M=CurveMath, $=id=>document.getElementById(id);
  const colors=['#0b5796','#ac344b','#03705c'];
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const fmt=(n,d=9)=>String(Number(n.toPrecision(d))).replace(/-/g,'−');
  const coord=p=>'('+fmt(p.x)+', '+fmt(p.y)+')';
  const badge=i=>'<b class="gp-badge" style="--ink:'+colors[i]+'">'+'ABC'[i]+'</b>';
  const pairName=p=>badge(p.a.index)+'<span class="gp-and">&amp;</span>'+badge(p.b.index);
  function units(v) {
    if(v>1e-6&&v<1e5)for(let q=2;q<=180;q++) {
      const n=Math.round(q*v);
      if(n%q && Math.abs(v-n/q)<1e-11*Math.max(1,v))return n+'/'+q+' ≈ '+fmt(v,6);
    }
    return fmt(v);
  }
  const names=['Intersections','Axes','Area'];
  const rows=[0,1,2].map(()=>({axis:'y',text:''}));
  let active=false,row=0,model=null,tab=0,items=[],focus=null,view=null,home=null,drag=null,shift=false;
  const panel=()=>$('graphPanel');
  const input=i=>$('gp-in-'+i);
  const variable=i=>rows[i].axis==='y'?'x':'y';
  const W=300,H=202;
  const colorsForArea=['#d48915','#9c7acf','#21a396','#d26941'];
  function bounds(pts,defaultSpan=4) {
    const span=k=>{
      const vals=pts.map(p=>p[k]);
      const a=Math.min(...vals),b=Math.max(...vals);
      const pad=(b-a||defaultSpan)*0.18;
      return a===b?[a-defaultSpan*.68,a+defaultSpan*.68]:[a-pad,b+pad];
    };
    const [l,r]=span('x'),[b,t]=span('y');
    return {l,r,b,t};
  }
  function features(c) {
    return [...c.axes.x||[],...c.axes.y||[],...M.roots(M.derivative(c.p)).map(t=>M.point(c,t))];
  }
  function fit() {
    const pts=[{x:0,y:0},...model.curves.flatMap(features),...model.pairs.flatMap(p=>p.points.map(q=>q.point))];
    const start=bounds(pts);
    for(const c of model.curves) {
      const k=c.swap?'y':'x';
      const v=pts.map(p=>p[k]);
      if(Math.max(...v)===Math.min(...v)){
        const radius=(c.swap?start.t-start.b:start.r-start.l)*.33;
        pts.push(M.point(c,-radius),M.point(c,radius));
      }
    }
    return bounds(pts);
  }
  function faceFit(f) {
    const pts=f.path.flatMap(e=>[e.from,...M.roots(M.derivative(e.c.p))
      .filter(t=>(t-e.t)*(t-e.end)<0).map(t=>M.point(e.c,t))]);
    return bounds(pts);
  }
  const X=x=>(x-view.l)*W/(view.r-view.l),Y=y=>(view.t-y)*H/(view.t-view.b);
  const pixel=p=>X(p.x)+','+Y(p.y);
  // A cubic Hermite segment has an exact cubic Bézier representation.
  function arc(c,s,t,move=true) {
    const a=M.point(c,s),b=M.point(c,t),d=M.derivative(c.p),step=(t-s)/3;
    function control(p,h,z) {
      const v=h*M.at(d,z);
      return c.swap?{x:p.x+v,y:p.y+h}:{x:p.x+h,y:p.y+v};
    }
    return (move?'M'+pixel(a):'')+'C'+pixel(control(a,step,s))+' '+pixel(control(b,-step,t))+' '+pixel(b);
  }
  function ticks(a,b,num) {
    const dx=(b-a)/num, p=10**Math.floor(Math.log10(dx));
    const h=p*([1,2,2.5,5,10].find(n=>n*p>=dx)||10),values=[];
    const first=Math.ceil(a/h);
    for(let i=0;i<16;i++){
      const v=(first+i)*h;
      if(v>b)break;
      values.push(v);
    }
    return values;
  }
  const clamp=(x,a,b)=>Math.min(Math.max(a,x),b);
  function draw() {
    const {l,r,b,t}=view;
    const x0=X(0),y0=Y(0);
    let grid='',labels='',axes='',curves='',dots='',fill='';
    const axisX=clamp(y0,1,H-1),axisY=clamp(x0,1,W-1);
    for(const x of ticks(l,r,5)){
      const u=X(x);
      if(x!==0){
        grid+='<path d="M'+u+' 0V'+H+'"/>';
        if(u>14&&u<W-18)labels+='<text x="'+u+'" y="'+(axisX>H-22?axisX-5:axisX+14)+'" text-anchor="middle">'+fmt(x,5)+'</text>';
      }
    }
    for(const y of ticks(b,t,4)){
      const v=Y(y);
      if(y!==0){
        grid+='<path d="M0 '+v+'H'+W+'"/>';
        const left=axisY>42;
        if(v>14&&v<H-6)labels+='<text x="'+(left?axisY-5:axisY+5)+'" y="'+(v+4)+'" text-anchor="'+(left?'end':'start')+'">'+fmt(y,5)+'</text>';
      }
    }
    if(x0>=0&&x0<=W)axes+='<path d="M'+x0+' 0V'+H+'"/>';
    if(y0>=0&&y0<=H)axes+='<path d="M0 '+y0+'H'+W+'"/>';
    if(x0>11&&x0<W&&y0>0&&y0<H-14)labels+='<text x="'+(x0-10)+'" y="'+(y0+13)+'">0</text>';
    labels+='<text x="288" y="'+clamp(axisX-6,12,H-5)+'" class="gp-axis">x</text><text x="'+clamp(axisY+6,6,W-11)+'" y="12" class="gp-axis">y</text>';
    const faces=focus?.pair?.faces||model.faces;
    faces.forEach((f,i)=>{
      const selected=focus?.face===f;
      const opacity=selected ? .58 : focus?.face ? .08 : tab===2 ? .39 : .22;
      const path=f.path.map((e,j)=>arc(e.c,e.t,e.end,!j)).join('')+'Z';
      fill+='<path data-face="'+i+'" fill="'+colorsForArea[i%4]+'" fill-opacity="'+opacity+'" d="'+path+'"><title>Area '+fmt(f.area)+'</title></path>';
    });
    for(const c of model.curves){
      const fade=focus?.pair&&![focus.pair.a,focus.pair.b].includes(c);
      const start=c.swap?b:l,end=c.swap?t:r;
      // Clip to visible intervals before drawing steep, highly zoomed curves.
      const lo=c.swap?l:b,hi=c.swap?r:t;
      const cut=[start,end];
      for(const edge of [lo,hi]){
        const p=c.p.slice(); p[0]-=edge;
        cut.push(...M.roots(p).filter(z=>start<z&&z<end));
      }
      cut.sort((a,b)=>a-b);
      for(let i=1;i<cut.length;i++){
        const v=M.at(c.p,(cut[i-1]+cut[i])/2);
        if(v>=lo&&v<=hi)curves+='<path d="'+arc(c,cut[i-1],cut[i])+'" stroke="'+colors[c.index]+'" opacity="'+(fade ? .26 : 1)+'"/>';
      }
    }
    const hits=[];
    for(const item of items){
      if(item.point&&!hits.some(h=>M.samePt(h,item.point)))hits.push(item.point);
    }
    if(tab===2)for(const p of focus?.pair?[focus.pair]:model.pairs)for(const q of p.points)
      if(!hits.some(h=>M.samePt(h,q.point)))hits.push(q.point);
    for(const p of hits) {
      const hot=focus?.point&&M.samePt(p,focus.point);
      const i=items.findIndex(it=>it.point&&M.samePt(p,it.point));
      dots+='<g data-hit="'+i+'" transform="translate('+X(p.x)+' '+Y(p.y)+')"><title>'+coord(p)+'</title><circle r="10" fill="transparent"/><circle r="'+(hot?5:3.6)+'" stroke="#15271f" stroke-width="1.7" fill="'+(hot?'#ffc147':'#fff')+'"/></g>';
    }
    $('gp-plot').innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Equation graph, '+model.faces.length+' enclosed region'+(model.faces.length===1?'':'s')+'"><g stroke="#bdcec4" stroke-width=".75">'+grid+'</g>'+fill+'<g stroke="#566c60" stroke-width="1.15">'+axes+'</g><g class="gp-labels">'+labels+'</g><g fill="none" stroke-width="2.5" pointer-events="none">'+curves+'</g>'+dots+'</svg>';
  }
  function zoom(factor) {
    if((factor<1&&view.r-view.l<(home.r-home.l)/5000)||(factor>1&&view.r-view.l>(home.r-home.l)*300))return;
    const cx=(view.l+view.r)/2,cy=(view.b+view.t)/2;
    for(const k of ['l','r','b','t']){
      const v='lr'.includes(k)?cx:cy;
      view[k]=v+(view[k]-v)*factor;
    }
    draw();
  }

  function choose(i) {
    row=i;
    for(let j=0;j<3;j++)$('gp-row-'+j)?.classList.toggle('gp-current',j===i);
    const x=variable(i);
    $('gp-keys').innerHTML=[x,x+'²',x+'³','−','+','/'].map(k=>'<button type="button" data-add="'+k+'">'+k+'</button>').join('');
  }
  function place(i,at=rows[i].text.length,focusInput=false) {
    const el=input(i);
    if(focusInput)el.focus?.({preventScroll:true});
    el.setSelectionRange?.(at,at);
    choose(i);
  }
  function sync(i) {
    const el=input(i), r=rows[i];
    let s=el.value,at=el.selectionStart??s.length;
    const prefix=s.match(/^\s*([xy])\s*=\s*/i);
    if(prefix){
      r.axis=prefix[1].toLowerCase();
      s=s.slice(prefix[0].length);at-=prefix[0].length;
    }else if(!s.includes('=')&&/[xy]/i.test(s)&&!(/x/i.test(s)&&/y/i.test(s)))r.axis=/x/i.test(s)?'y':'x';
    const pretty=t=>t.replace(/\^(2|3)(?!\d)/g,(_,n)=>n==='2'?'²':'³').replace(/-/g,'−').replace(/\*/g,'×');
    at=pretty(s.slice(0,Math.max(at,0))).length;
    r.text=pretty(s);
    if(el.value!==r.text){el.value=r.text;el.setSelectionRange?.(at,at)}
    $('gp-var-'+i).textContent=s.includes('=')?'Eq':r.axis+' =';
    $('gp-error').textContent='';
    if(row===i)choose(i);
  }
  function insert(value) {
    const el=input(row),r=rows[row];
    let a=el.selectionStart??r.text.length,b=el.selectionEnd??a;
    if(value==='DEL'){if(a===b)a=Math.max(0,a-1);value=''}
    if(value==='AC'){a=0;b=r.text.length;value=''}
    const text=r.text.slice(0,a)+value+r.text.slice(b);
    if(text.length>120)return;
    el.value=text;
    el.setSelectionRange?.(a+value.length,a+value.length);
    sync(row);
  }
  function editor() {
    model=null;focus=null;shift=false;drag=null;
    panel().innerHTML='<div class="gp-head"><strong>Equations</strong><button data-do="clear">Clear all</button></div>'+
      rows.map((r,i)=>'<div class="gp-row" id="gp-row-'+i+'" style="--ink:'+colors[i]+'">'+badge(i)+
      '<button id="gp-var-'+i+'" class="gp-var" data-axis="'+i+'" aria-label="Switch variables for '+'ABC'[i]+'">'+(r.text.includes('=')?'Eq':r.axis+' =')+'</button>'+
      '<input id="gp-in-'+i+'" type="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="120" aria-label="Equation '+'ABC'[i]+'" placeholder="'+(i?'Optional':'Enter equation')+'">'+
      '<button data-erase="'+i+'" aria-label="Clear equation '+'ABC'[i]+'">×</button></div>').join('')+
      '<div id="gp-keys"></div><div id="gp-error" role="alert"></div><button class="gp-plot-btn" data-do="plot">Plot equations</button>';
    rows.forEach((r,i)=>{
      const el=input(i);
      el.value=r.text;
      el.onfocus=()=>choose(i);
      el.oninput=()=>sync(i);
      el.onpaste=e=>{
        const text=e.clipboardData?.getData('text/plain')||'';
        const pieces=text.split(/[\r\n;]+/).filter(t=>t.trim());
        if(pieces.length<2)return;
        e.preventDefault();
        if(pieces.length>3-i){$('gp-error').textContent='Only three equations fit.';return}
        pieces.forEach((s,j)=>{input(i+j).value=s.trim();sync(i+j)});
      };
    });
    place(row);
  }
  function plot() {
    const curves=[];
    let i=0;
    try{
      for(i=0;i<3;i++) {
        const r=rows[i];
        if(r.text.trim())curves.push(M.parse(r.text,r.axis,i));
      }
      model=M.analyse(curves);
      home=fit();view={...home};shift=false;
    }catch(e){
      model=null;
      if(i<3)choose(i);
      $('gp-error').textContent=(i<3?'ABC'[i]+' · ':'')+e.message;
      return;
    }
    panel().innerHTML='<div class="gp-head"><button data-do="edit" class="gp-edit">Edit</button><span class="gp-legend">'+
      curves.map(c=>'<button data-edit="'+c.index+'" aria-label="Edit equation '+c.id+'" title="'+esc(rows[c.index].text)+'">'+badge(c.index)+'</button>').join('')+
      '</span><div class="gp-zoom"><button data-do="minus" aria-label="Zoom out">−</button><button data-do="fit">Fit</button><button data-do="plus" aria-label="Zoom in">+</button></div></div>'+
      '<div id="gp-plot"></div><div id="gp-tabs">'+names.map((n,i)=>'<button data-tab="'+i+'">'+n+'</button>').join('')+
      '</div><div id="gp-list" aria-live="polite"></div>';
    const plot=$('gp-plot');
    plot.onpointerdown=e=>{
      if(e.button!==0)return;
      plot.setPointerCapture?.(e.pointerId);
      drag={x:e.clientX,y:e.clientY,v:{...view},target:e.target,moved:false};
    };
    plot.onpointermove=e=>{
      if(!drag)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      const v=drag.v,rect=plot.getBoundingClientRect();
      const u=(v.r-v.l)*dx/rect.width,w=(v.t-v.b)*dy/rect.height;
      view={l:v.l-u,r:v.r-u,b:v.b+w,t:v.t+w};draw();
    };
    plot.onpointercancel=()=>{drag=null};
    plot.onpointerup=()=>{
      const last=drag;drag=null;
      if(!last||last.moved)return;
      const hit=last.target.closest('[data-hit]'),face=last.target.closest('[data-face]');
      if(hit&&+hit.dataset.hit>=0)select(+hit.dataset.hit);
      else if(face){
        const f=(focus?.pair?.faces||model.faces)[+face.dataset.face];
        if(tab!==2)results(2);
        const i=items.findIndex(o=>o.face===f);
        if(i>=0)select(i);
      }
    };
    results(curves.length===1?1:0);
  }
  function select(i) {
    focus=items[i]||null;
    $('gp-list').querySelectorAll?.('.gp-item').forEach((el,j)=>{
      el.classList.toggle('gp-chosen',j===i);
      if(i===j){
        const box=$('gp-list');
        if(el.offsetTop<box.scrollTop||el.offsetTop+el.offsetHeight>box.scrollTop+box.clientHeight)
          box.scrollTop=el.offsetTop;
      }
    });
    if(focus?.face)view=faceFit(focus.face);
    else if(focus?.point){
      const p=focus.point;
      if(X(p.x)<8||X(p.x)>W-8||Y(p.y)<8||Y(p.y)>H-8) {
        const dx=(view.r-view.l)/2,dy=(view.t-view.b)/2;
        view={l:p.x-dx,r:p.x+dx,b:p.y-dy,t:p.y+dy};
      }
    }else view={...home};
    draw();
  }
  function results(n) {
    tab=n;items=[];focus=null;
    $('gp-tabs').querySelectorAll?.('button').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)));
    function add(label,value,info={}){items.push({label,value,...info})}
    if(tab===0){
      if(!model.pairs.length)add('','Add a second equation to compare.');
      for(const p of model.pairs) {
        const label=pairName(p);
        if(!p.points.length)add(label,p.coincident?'Same curve · infinite intersections':'No intersection',{pair:p});
        for(const q of p.points)add(label,(q.tangent?'Tangent ':'')+coord(q.point),{point:q.point,pair:p});
      }
    }else if(tab===1){
      for(const c of model.curves)for(const axis of ['x','y']){
        const pts=c.axes[axis],label=badge(c.index)+' '+axis+'-axis';
        if(!pts?.length)add(label,pts?'No intercept':'Entire '+axis+'-axis');
        else for(const point of pts)add(label,coord(point),{point});
      }
    }else{
      if(!model.faces.length)add('','No enclosed area.');
      else{
        add('Total area',units(model.area)+' units²');
        model.faces.forEach((f,i)=>add('<i style="background:'+colorsForArea[i%4]+'"></i>Region '+(i+1),units(f.area)+' units²',{face:f}));
      }
      if(model.pairs.length===3)for(const p of model.pairs)add(pairName(p),p.area?units(p.area)+' units²':'No enclosed area',{pair:p});
    }
    const list=$('gp-list');
    list.innerHTML=items.map((o,i)=>'<button class="gp-item" data-item="'+i+'"><span>'+o.label+'</span><span>'+o.value+'</span></button>').join('');
    list.scrollTop=0;draw();
  }

  function toggle() {
    active=!active;
    $('lcdScreen').classList.toggle('gp-open',active);
    $('graphsButton').setAttribute('aria-pressed',String(active));
    panel().hidden=!active;
    if(!active){panel().innerHTML='';drag=null;model=null;return}
    panel().onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      const d=btn.dataset;
      if(d.do==='plot')plot();
      if(d.do==='edit'||d.edit!==undefined){if(d.edit!==undefined)row=+d.edit;editor()}
      if(d.do==='clear'){rows.forEach(r=>{r.text='';r.axis='y'});row=0;editor()}
      if(d.do==='fit'){view={...home};select(-1)}
      if(d.do==='plus'||d.do==='minus')zoom(d.do==='plus' ? .68 : 1/.68);
      if(d.tab!==undefined){view={...home};results(+d.tab)}
      if(d.item!==undefined)select(+d.item);
      if(d.add!==undefined)insert(d.add);
      if(d.erase!==undefined){choose(+d.erase);insert('AC')}
      if(d.axis!==undefined){
        const i=+d.axis,r=rows[i],el=input(i);
        r.axis=variable(i);
        el.value=r.text.replace(/[xy]/gi,m=>m.toLowerCase()==='x'?'y':'x');
        sync(i);place(i);
      }
    };
    editor();
  }
  function key(k) {
    if(k==='MENU'||k==='ON'){toggle();handleKey(k);return}
    if(model){
      if(['AC','DEL','EQ','CALC'].includes(k)){editor();return}
      if(k==='LEFT'||k==='RIGHT'){view={...home};results((tab+(k==='LEFT'?2:1))%3);return}
      if(k==='UP'||k==='DOWN'){
        const i=items.indexOf(focus);
        select(((i<0&&k==='UP'?0:i)+(k==='DOWN'?1:-1)+items.length)%items.length);return;
      }
      if(k==='ADD'||k==='SUB'){zoom(k==='ADD' ? .68 : 1/.68);return}
      if(k==='0'){view={...home};select(-1);return}
      if(!/^[1-3]$/.test(k))return;
      row=Number(k)-1;editor();return;
    }
    if(k==='EQ'||k==='CALC'){plot();return}
    if(k==='UP'||k==='DOWN'){
      const next=(row+(k==='DOWN'?1:2))%3;
      place(next,rows[next].text.length,document.activeElement===input(row));return;
    }
    const field=input(row);
    if(k==='LEFT'||k==='RIGHT'){
      const pos=(field.selectionStart??rows[row].text.length)+(k==='LEFT'?-1:1);
      place(row,clamp(pos,0,rows[row].text.length),true);return;
    }
    if(k==='SHIFT'){shift=!shift;return}
    const v=variable(row);
    const map={X:v,X2:(rows[row].text?'':v)+(shift?'³':'²'),POW:'^',ADD:'+',SUB:'−',MUL:'×',DIV:'/',NEG:'−',DOT:'.',FRAC:'/',LPAREN:'(',RPAREN:')',PI:'π',DEL:'DEL',AC:'AC'};
    shift=false;
    if(/^[0-9]$/.test(k))insert(k);
    else if(map[k])insert(map[k]);
  }
  function keyboard(e) {
    if(e.key==='Escape'){e.preventDefault();if(model)editor();else toggle();return}
    if(e.target?.tagName==='BUTTON'&&(e.key==='Enter'||e.key===' '))return;
    const k=({ArrowLeft:'LEFT',ArrowRight:'RIGHT',ArrowUp:'UP',ArrowDown:'DOWN',Enter:'EQ',Backspace:'DEL','+':'ADD','-':'SUB'})[e.key]||e.key;
    if(!model&&e.target?.tagName==='INPUT'&&!['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','Backspace'].includes(e.key)||model&&/^[+\-0123]$/.test(e.key)){
      e.preventDefault();key(k);
    }else if(!model&&/^[xy0-9=^()*+./-]$/i.test(e.key)){
      e.preventDefault();place(row,input(row).selectionStart??rows[row].text.length,true);insert(e.key)
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(active&&!model&&e.target.closest?.('[data-key],#gp-keys button'))e.preventDefault();
  });
  return {get active(){return active},toggle,key,keyboard};
})();
