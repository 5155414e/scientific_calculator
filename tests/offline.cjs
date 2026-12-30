const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '../dist');
const origin = 'https://calculator.example/';
let online = true;
let gateway = false;
let networkRequests = 0;
const memory = new Map();
const handlers = new Map();
const mime = {'.css':'text/css','.html':'text/html','.js':'application/javascript','.webmanifest':'application/manifest+json','.png':'image/png'};
let activated = false;
const caches = {
  async open(name) {
    if (!memory.has(name)) memory.set(name, new Map());
    return {
      async put(url, response) { memory.get(name).set(url, response.clone()); },
      async match(url) { return memory.get(name).get(url)?.clone(); }
    };
  },
  async keys() {return [...memory.keys()];},
  async delete(name) {return memory.delete(name);}
};
const worker = {
  self: {
    registration:{scope:origin},
    addEventListener: (event, fn) => handlers.set(event,fn),
    async skipWaiting() {},
    clients:{async claim(){activated=true;}}
  },
  caches, Request, Response, URL,
  fetch: async request => {
    networkRequests++;
    if (!online) throw new Error('No network');
    if (gateway) return new Response('<html>Sign in</html>',{headers:{'content-type':'text/html'}});
    const pathname = new URL(request.url).pathname;
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname.slice(1));
    return new Response(fs.readFileSync(file),{headers:{'content-type':mime[path.extname(file)]}});
  }
};
vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),worker);
async function dispatchLifecycle(name) {
  let promise;
  handlers.get(name)({waitUntil: p=>promise=p});
  await promise;
}
async function request(url, mode='navigate', method='GET') {
  let response;
  handlers.get('fetch')({request:{url,mode,method},respondWith:p=>response=p});
  return response && await response;
}
async function ready() {
  let value, task;
  handlers.get('message')({
    data:{type:'CHECK_OFFLINE_READY'},ports:[{postMessage:v=>value=v.ready}],waitUntil:p=>task=p
  });
  await task;
  return value;
}
(async()=>{
  await dispatchLifecycle('install');
  await dispatchLifecycle('activate');
  assert.ok(activated);
  assert.equal(await ready(),true);
  assert.equal(networkRequests,9);
  // Simulate a cold navigation and loading all bundled resources without internet.
  online=false;
  const html = await (await request(origin)).text();
  const htmlAlternate = await (await request(origin+'index.html?offline=1')).text();
  assert.equal(html,htmlAlternate);
  assert.equal(html,fs.readFileSync(path.join(root,'index.html'),'utf8'));
  const manifest = await (await request(origin+'manifest.webmanifest','cors')).json();
  assert.equal(manifest.display,'standalone');
  const script = await (await request(origin+'pwa.js','cors')).text();
  assert.ok(script.includes('CHECK_OFFLINE_READY'));
  for(const asset of [...manifest.icons.map(v=>v.src),'icons/apple-touch-icon.png']){
    const result=await request(origin+asset,'no-cors');
    assert.equal(result.headers.get('content-type'),'image/png');
    assert.ok((await result.arrayBuffer()).byteLength>1000);
  }
  assert.equal(networkRequests,9,'offline restart must not request network');
  assert.equal(await ready(),true);
  assert.equal(await request(origin+'api/private','cors'),undefined);
  assert.equal(await request('https://elsewhere.example/'),undefined);
  assert.equal(await request(origin,'navigate','POST'),undefined);
  // Evaluate calculator functions using the HTML fetched from the offline cache.
  const code = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const curves=await (await request(origin+'curves.js','cors')).text();
  const graph=await (await request(origin+'graph.js','cors')).text();
  assert.match(await (await request(origin+'graph.css','cors')).text(),/#graphPanel/);
  const elements=new Map();
  const item = {setAttribute(){},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},classList:{toggle(){}},style:{},scrollBy(){},getContext:()=>new Proxy({},{get:()=>()=>{}})};
  const calc = {
    document:{querySelectorAll:()=>[],addEventListener(){},getElementById(id){
      if(!elements.has(id))elements.set(id,{...item});
      return elements.get(id);
    }},
    window:{},requestAnimationFrame:f=>f(),assert,console
  };
  vm.runInNewContext(curves,calc);
  vm.runInNewContext(graph,calc);
  vm.runInNewContext(code,calc);
  vm.runInNewContext(`
    const keys=t=>t.split(' ').forEach(handleKey);
    for(const mode of MODES){switchMode(mode.id);renderLCD()}
    switchMode('comp');keys('4 ADD');
    GraphPanel.toggle();
    keys('X X2 DOWN 2 X EQ');
    const graphResults=()=>document.getElementById('gp-list').innerHTML;
    assert.ok(graphResults().includes('(2, 4)'));
    assert.match(document.getElementById('gp-plot').innerHTML,/data-face/);
    keys('RIGHT');assert.match(graphResults(),/y-axis/);
    keys('RIGHT');assert.ok(graphResults().includes('4/3'));
    GraphPanel.toggle();keys('1 EQ');assert.equal(S.result,'5');
    console.log('PASS: offline graph keypad, intersections, axes, area and calculator state restoration.');
    keys('AC 2 ADD 3 EQ');assert.equal(S.result,'5');
    keys('AC 1 FRAC 2 RIGHT ADD 1 FRAC 3 EQ');assert.equal(S.result,'5/6');
    keys('LEFT LEFT DEL 4 EQ');assert.equal(S.result,'3/4');
    keys('AC SIN 3 0 EQ');assert.ok(Math.abs(S.ans-0.5)<1e-10);assert.equal(S.expr,'sin(30');
    keys('AC 2 ADD LPAREN 3 ADD LPAREN 4 EQ');assert.equal(S.result,'9');
    for(const seq of ['SIN 3 0 ADD','2 RPAREN','LPAREN']){
      keys('AC '+seq+' EQ');assert.match(S.result,/ERROR/);
    }
    function natural(sequence,expected,markup){
      keys('AC '+sequence);
      const html=renderRow();
      assert.ok(html.includes(markup),html);
      assert.ok(!html.includes('sqrt(')&&!html.includes('^'),html);
      keys('EQ');assert.ok(Math.abs(S.ans-expected)<1e-10,sequence+' '+S.result);
      assert.ok(!S.result.includes('ERROR'));
    }
    for (const [key,fn,degrees] of [['SIN','sin',30],['COS','cos',60],['TAN','tan',45]]) {
      const arg=key==='TAN'?'1':'0 DOT 5';
      natural('SHIFT '+key+' '+arg+' RPAREN',degrees,fn+'⁻¹(');
      assert.ok(!renderRow().includes('a'+fn+'('));
      assert.equal(displayMath('a'+fn+'(x)'),fn+'⁻¹(x)');
      keys('AC SHIFT '+key+' DEL');assert.equal(S.expr,'');
    }
    keys('SHIFT MENU 2 2');
    natural('SHIFT SIN 1 RPAREN',Math.PI/2,'sin⁻¹(');
    keys('SHIFT MENU 2 1');
    natural('2 X2',4,'math-exponent');
    natural('2 POW 1 0 RIGHT ADD 1',1025,'math-exponent');
    natural('SQRT 2',Math.sqrt(2),'radicand');
    natural('SQRT 9 ADD 7 RIGHT ADD 3',7,'radicand');
    natural('SQRT 3 X2 ADD 4 X2',5,'math-exponent');
    natural('SHIFT SQRT 2 7',3,'root-index');
    natural('3 SHIFT POW 6 4',4,'radicand');
    natural('2 POW 1 3 LEFT 2 DEL RIGHT RIGHT',8192,'math-exponent');
    natural('LPAREN 2 ADD 3 RPAREN X2',25,'math-exponent');
    natural('2 POW SQRT 9',8,'radicand');
    natural('SQRT 1 FRAC 4',0.5,'radicand');
    const lcd=()=>document.getElementById('lcdBody').innerHTML;
    keys('AC OPTN');
    assert.doesNotMatch(lcd(),/∫/);
    assert.match(lcd(),/Toggle DEG.*CALC.*SOLVE.*Derivative.*Sum.*Polar.*Rectangular.*sinh.*atanh/);
    keys('2');assert.equal(S.form.name,'CALC');
    keys('AC INT 0 UP 3 RIGHT X X2 EQ');
    assert.equal(S.result,'9');assert.equal(S.graphInfo.diff,'dx');
    assert.match(lcd(),/intCanvas/);
    keys('AC INT 0 UP 2 RIGHT');
    S.intData.diff='dy';
    keys('X X2 EQ');
    assert.equal(S.result,'2.6666667');assert.equal(S.graphInfo.diff,'dy');
    assert.match(lcd(),/intCanvas/);
    console.log('PASS: Calculate options contain no example integrals. Custom dx and dy graph tests passed.');
    keys('AC SHIFT MENU 3 1 3 AC 1 0 0 DIV 7 EQ');assert.equal(S.result,'14.286');
    keys('MENU NEG');
    assert.equal(S.mode,'equation');
    assert.match(lcd(),/1: Simul Equation.*2: Polynomial/);
    keys('2');assert.match(lcd(),/2: Quadratic.*3: Cubic.*4: Quartic/);
    keys('2 1 EQ NEG 5 EQ 6 EQ');assert.match(S.eq.out,/x₁=3, x₂=2/);
    assert.ok(S.eq.plot);
    assert.match(lcd(),/lcd-graph-wrap.*lcd-graph-canvas.*Minimum y/);
    changeGraphAxis(1);assert.match(S.eq.out,/y₁=3/);assert.match(lcd(),/Minimum x/);
    S.eq.plot=false;renderLCD();assert.doesNotMatch(lcd(),/lcd-graph-canvas/);
    changeGraphAxis(0);
    assert.match(polynomialGraph([1,-5,6],false),/Minimum y.*2.5, −0.25/);
    assert.match(polynomialGraph([1,-5,6],true),/Minimum x.*−0.25, 2.5/);
    assert.equal(polynomialData([1,0,-3,0]).zeros.length,3);
    assert.equal(polynomialData([1,0,-3,2]).zeros.length,2);
    assert.equal(polynomialData([1,0,0,0]).turns.length,0);
    assert.equal(polynomialData([1,0,1]).zeros.length,0);
    keys('OPTN 2 3 1 EQ 0 EQ NEG 3 EQ 0 EQ');assert.ok(S.eq.plot);
    assert.match(lcd(),/lcd-graph-canvas.*Maximum y.*Minimum y/);
    assert.match(polynomialGraph(S.eq.slots.map(t=>evalMath(t)),false),/Maximum y.*−1, 2.*Minimum y.*1, −2/);
    const coeffs=values=>values.forEach(v=>{for(const k of String(v))handleKey(k==='-'?'NEG':k==='.'?'DOT':k);handleKey('EQ')});
    keys('MENU NEG DOWN EQ DOWN EQ');
    assert.equal(S.eq.slots.length,4);assert.match(lcd(),/Cubic/);
    coeffs([1,-6,11,-6]);assert.equal(S.eq.out,'x₁=1, x₂=2, x₃=3');
    keys('EQ');assert.match(lcd(),/x₁=1/);keys('DOWN');assert.match(lcd(),/x₂=2/);
    keys('EQ EQ');assert.equal(S.eq.out,'');assert.equal(S.eq.slots[2],'11');
    keys('AC');assert.ok(S.eq.slots.every(v=>v==='0'));
    coeffs([1,-3,3,-1]);assert.equal(S.eq.out,'x₁=1, x₂=1, x₃=1');
    keys('OPTN 2 3');coeffs([1,-5,6,0]);assert.equal(S.eq.out,'x₁=0, x₂=2, x₃=3');
    assert.ok(polynomialData([1,-5,6,0]).zeros.includes(0));
    keys('OPTN 2 3');coeffs([1,0,0,-1]);assert.match(S.eq.out,/i/);
    keys('OPTN 2 4');coeffs([1,0,-5,0,4]);assert.equal(S.eq.out,'x₁=-2, x₂=-1, x₃=1, x₄=2');
    keys('OPTN 1');assert.match(lcd(),/2 unknowns.*3 unknowns.*4 unknowns/);
    keys('2');assert.match(lcd(),/eq-table.*RHS/);
    keys('DOWN RIGHT');assert.equal(S.eq.active,4);
    keys('UP LEFT');assert.equal(S.eq.active,0);
    // User's guide, printed p. 25
    coeffs([1,2,3,2,3,4]);assert.equal(S.eq.out,'x=-1  y=2');
    assert.doesNotMatch(lcd(),/lcd-graph-canvas/);
    keys('EQ');assert.match(lcd(),/x=-1/);
    keys('STO NEG');assert.equal(S.vars.A,-1);
    keys('DOWN');assert.match(lcd(),/y=2/);
    keys('AC');assert.equal(S.eq.slots.join(','),'1,2,3,2,3,4');
    keys('AC');assert.equal(S.eq.slots.join(','),'0,0,0,0,0,0');
    coeffs([1,2,3,2,4,6]);assert.equal(S.eq.out,'Infinite solutions');
    keys('EQ');coeffs([1,2,3,2,4,7]);assert.equal(S.eq.out,'No solution');
    assert.equal(linearSystem([1,0,1e20,0,0,1],2),'No solution');
    keys('OPTN 1 3');coeffs([0,1,1,5,1,2,3,14,2,-1,3,9]);
    assert.equal(S.eq.out,'x=1  y=2  z=3');
    keys('OPTN 1 4');assert.equal(S.eq.slots.length,20);
    coeffs([1,1,1,1,10,0,1,1,1,9,0,0,1,1,7,0,0,0,1,4]);
    assert.equal(S.eq.out,'x=1  y=2  z=3  w=4');
    keys('OPTN 2 LEFT 1 2');assert.equal(S.eq.system,2);
    keys('NEG EQ');assert.equal(S.eq.active,0);assert.match(lcd(),/Syntax ERROR/);
    console.log('PASS: Equation/Func selection, two to four unknowns, cubic and quartic roots, LCD graphs and result navigation.');
    switchMode('matrix');keys('1 EQ 2 EQ 3 EQ 4 EQ');assert.equal(matDet(S.mat.data.A),-2);
    setTheme('black');setTheme('gradient');setTheme('pink');
    switchMode('stat');keys('1 EQ 2 EQ 3 EQ 4 EQ');assert.match(calcStat(),/2.5/);
    console.log('Offline calculator arithmetic, fractions, settings, equation, matrix and statistics passed; all 12 modes initialized.');
  `,calc);
  assert.equal(networkRequests,9);
  online=true;gateway=true;
  await assert.rejects(dispatchLifecycle('install'),/Missing app asset/);
  assert.equal(await ready(),true,'failed refresh must leave installed cache intact');
  console.log('PASS: service worker installation, manifest and icons, cached offline reload, asset allowlist and failed-refresh protection.');
})().catch(e=>{console.error(e);process.exitCode=1});
