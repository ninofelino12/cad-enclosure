const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const wrap = document.getElementById('canvasWrap');

let boards = [];
let selectedBoard = null;
let boardRot = 0;
let parts = []; // catalog
let placed = []; // placed parts
let scale = 4;
let panX = 0, panY = 0;
let dragging = null; // placed index
let dragOffset = {x:0,y:0};

const params = { wall:2.0, clearance:1.5, cr:3.0 };

function resize(){ canvas.width=wrap.clientWidth; canvas.height=wrap.clientHeight; draw(); }
window.addEventListener('resize', resize);

fetch('/api/boards').then(r=>r.json()).then(data=>{
  boards=data;
  const sel=document.getElementById('boardSel');
  data.forEach(b=>{const o=document.createElement('option');o.value=b.id;o.textContent=b.name;sel.appendChild(o);});
  selectedBoard=data[0]; sel.value=data[0].id;
  resize();
});
document.getElementById('boardSel').addEventListener('change', e=>{ selectedBoard=boards.find(b=>b.id===e.target.value); draw(); });
document.getElementById('boardRot').addEventListener('change', e=>{ boardRot=parseInt(e.target.value); draw(); });
['wall','clearance','cr'].forEach(id=>document.getElementById(id).addEventListener('input',()=>{ params.wall=parseFloat(document.getElementById('wall').value); params.clearance=parseFloat(document.getElementById('clearance').value); params.cr=parseFloat(document.getElementById('cr').value); draw(); }));

function loadParts(){
  fetch('/api/parts').then(r=>r.json()).then(data=>{
    parts=data; renderCatalog();
  }).catch(()=>{ document.getElementById('status').textContent='DB not configured'; });
}
loadParts();

function renderCatalog(){
  const el=document.getElementById('catalog'); el.innerHTML='';
  parts.forEach(p=>{
    const d=document.createElement('div'); d.className='partItem';
    d.innerHTML=`<span>${p.name}</span><span style="font-size:11px;color:#a6adc8">${p.width}x${p.height}</span>`;
    d.addEventListener('click',()=>{ addPlaced(p); });
    el.appendChild(d);
  });
}

document.getElementById('addPart').addEventListener('click',()=>{
  const p={name:document.getElementById('pname').value, kind:document.getElementById('pkind').value,
    width:parseFloat(document.getElementById('pw').value), height:parseFloat(document.getElementById('ph').value),
    thick:parseFloat(document.getElementById('pt').value), color:document.getElementById('pc').value};
  fetch('/api/parts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})
  .then(r=>r.json()).then(np=>{ parts.push(np); renderCatalog(); document.getElementById('status').textContent='Part added'; })
  .catch(e=>document.getElementById('status').textContent='Error: '+e);
});

function addPlaced(p){
  const b=selectedBoard; const w=params.wall, c=params.clearance;
  const innerW=b.width+2*c; const innerH=b.height+2*c;
  const bx=w+c; const by=w+c;
  placed.push({partId:p.id,name:p.name,x:bx,y:by,rot:0,width:p.width,height:p.height,color:p.color});
  renderPlaced(); draw();
}

function renderPlaced(){
  const el=document.getElementById('placed'); el.innerHTML='';
  placed.forEach((pp,i)=>{
    const d=document.createElement('div'); d.className='placed';
    d.innerHTML=`${pp.name} X<input type="number" step="0.1" value="${pp.x.toFixed(1)}" style="width:60px" data-field="x"> Y<input type="number" step="0.1" value="${pp.y.toFixed(1)}" style="width:60px" data-field="y"> R<input type="number" step="1" value="${pp.rot||0}" style="width:50px" data-field="rot"> <button data-i="${i}" style="width:auto;padding:2px 6px">x</button>`;
    d.querySelectorAll('input').forEach(inp=>{
      inp.addEventListener('change',()=>{
        const f=inp.dataset.field;
        placed[i][f]=parseFloat(inp.value);
        draw();
      });
    });
    d.querySelector('button').addEventListener('click',()=>{ placed.splice(i,1); renderPlaced(); draw(); });
    el.appendChild(d);
  });
}

function compute(){
  const base=selectedBoard; if(!base) return null;
  const b = {width:base.width,height:base.height};
  if(boardRot===90){ const t=b.width; b.width=b.height; b.height=t; }
  const w=params.wall; const c=params.clearance;
  const outerW=b.width+2*c+2*w; const outerH=b.height+2*c+2*w;
  const innerW=b.width+2*c; const innerH=b.height+2*c;
  return {b,outerW,outerH,innerW,innerH,w,c};
}

function draw(){
  const r=compute(); if(!r) return;
  const {b,outerW,outerH,innerW,innerH,w,c}=r;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const originX=(canvas.width/2)-(outerW*scale/2)+panX;
  const originY=(canvas.height/2)-(outerH*scale/2)+panY;
  function S(x,y){return [originX+x*scale, originY+y*scale];}
  // outer
  ctx.strokeStyle='#cdd6f4'; ctx.lineWidth=2;
  ctx.strokeRect(S(0,0)[0],S(0,0)[1],outerW*scale,outerH*scale);
  // inner
  ctx.strokeStyle='#89b4fa'; ctx.lineWidth=1; ctx.setLineDash([6,4]);
  ctx.strokeRect(S(w,w)[0],S(w,w)[1],innerW*scale,innerH*scale);
  ctx.setLineDash([]);
  // board outline (reference)
  const bx=w+c; const by=w+c;
  ctx.strokeStyle='#a6e3a1'; ctx.lineWidth=1.5; ctx.setLineDash([3,3]);
  ctx.strokeRect(S(bx,by)[0],S(bx,by)[1],b.width*scale,b.height*scale);
  ctx.setLineDash([]);
  // placed parts (with rotation)
  placed.forEach((pp,idx)=>{
    const [sx,sy]=S(pp.x,pp.y);
    const cx=sx+(pp.width*scale)/2;
    const cy=sy+(pp.height*scale)/2;
    ctx.save();
    ctx.translate(cx,cy);
    ctx.rotate((pp.rot||0)*Math.PI/180);
    ctx.fillStyle=pp.color; ctx.globalAlpha=0.6;
    ctx.fillRect(-pp.width*scale/2,-pp.height*scale/2,pp.width*scale,pp.height*scale);
    ctx.globalAlpha=1;
    ctx.strokeStyle='#fff'; ctx.lineWidth=1;
    ctx.strokeRect(-pp.width*scale/2,-pp.height*scale/2,pp.width*scale,pp.height*scale);
    ctx.fillStyle='#cdd6f4'; ctx.font='10px system-ui';
    ctx.fillText(pp.name,-pp.width*scale/2+2,-pp.height*scale/2+12);
    ctx.restore();
  });
  // ruler (mm)
  ctx.strokeStyle='#585b70'; ctx.fillStyle='#a6adc8'; ctx.font='9px monospace'; ctx.lineWidth=1;
  // horizontal top ruler
  const r0=S(0,0); 
  for(let mm=0; mm<=outerW; mm+=5){
    const x=originX+mm*scale;
    ctx.beginPath(); ctx.moveTo(x, originY-12); ctx.lineTo(x, originY-4); ctx.stroke();
    if(mm%10===0) ctx.fillText(mm, x+2, originY-14);
  }
  ctx.beginPath(); ctx.moveTo(originX, originY-12); ctx.lineTo(originX+outerW*scale, originY-12); ctx.stroke();
  // vertical left ruler
  for(let mm=0; mm<=outerH; mm+=5){
    const y=originY+mm*scale;
    ctx.beginPath(); ctx.moveTo(originX-12, y); ctx.lineTo(originX-4, y); ctx.stroke();
    if(mm%10===0) ctx.fillText(mm, originX-26, y+3);
  }
  ctx.beginPath(); ctx.moveTo(originX-12, originY); ctx.lineTo(originX-12, originY+outerH*scale); ctx.stroke();
  ctx.fillStyle='#cdd6f4'; ctx.font='12px system-ui';
  ctx.fillText(`Outer ${outerW.toFixed(1)}x${outerH.toFixed(1)}`, S(0,-4)[0], S(0,-4)[1]);
}

// drag
canvas.addEventListener('mousedown', e=>{
  const rect=canvas.getBoundingClientRect();
  const mx=e.clientX-rect.left; const my=e.clientY-rect.top;
  const r=compute(); if(!r) return;
  const {outerW,outerH}=r;
  const originX=(canvas.width/2)-(outerW*scale/2)+panX;
  const originY=(canvas.height/2)-(outerH*scale/2)+panY;
  // check placed (reverse)
  for(let i=placed.length-1;i>=0;i--){
    const pp=placed[i];
    const sx=originX+pp.x*scale; const sy=originY+pp.y*scale;
    if(mx>=sx && mx<=sx+pp.width*scale && my>=sy && my<=sy+pp.height*scale){
      dragging=i; dragOffset={x:mx-sx, y:my-sy}; return;
    }
  }
});
canvas.addEventListener('mousemove', e=>{
  if(dragging===null) return;
  const rect=canvas.getBoundingClientRect();
  const mx=e.clientX-rect.left; const my=e.clientY-rect.top;
  const r=compute(); const {outerW,outerH}=r;
  const originX=(canvas.width/2)-(outerW*scale/2)+panX;
  const originY=(canvas.height/2)-(outerH*scale/2)+panY;
  const pp=placed[dragging];
  pp.x=(mx-dragOffset.x-originX)/scale;
  pp.y=(my-dragOffset.y-originY)/scale;
  renderPlaced(); draw();
});
canvas.addEventListener('mouseup', ()=>{ if(dragging!==null){ dragging=null; renderPlaced(); } });
canvas.addEventListener('mouseleave', ()=>{ dragging=null; });
canvas.addEventListener('wheel', e=>{
  e.preventDefault();
  const factor=e.deltaY<0?1.1:0.9;
  scale=Math.max(0.5,Math.min(20,scale*factor));
  draw();
},{passive:false});

// save/load designs
document.getElementById('saveDesign').addEventListener('click',()=>{
  const r=compute(); const {b}=r;
  const d={name:document.getElementById('dname').value, boardId:b.id,
    wall:params.wall, clearance:params.clearance, cornerRadius:params.cr,
    baseHeight:parseFloat(document.getElementById('baseH')?.value||12), lidHeight:8, ventSlots:true, parts:placed};
  // base/lid not in form; use defaults
  d.baseHeight=12; d.lidHeight=8; d.ventSlots=true;
  fetch('/api/designs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
  .then(r=>r.json()).then(x=>{ document.getElementById('status').textContent='Saved design #'+x.id; loadDesignList(); })
  .catch(e=>document.getElementById('status').textContent='Error: '+e);
});

function loadDesignList(){
  fetch('/api/designs').then(r=>r.json()).then(data=>{
    const sel=document.getElementById('designSel'); sel.innerHTML='';
    data.forEach(d=>{const o=document.createElement('option');o.value=d.id;o.textContent=d.name+' (#'+d.id+')';sel.appendChild(o);});
  }).catch(()=>{});
}
document.getElementById('loadDesigns').addEventListener('click', loadDesignList);

document.getElementById('loadDesign').addEventListener('click',()=>{
  const id=document.getElementById('designSel').value;
  fetch('/api/designs').then(r=>r.json()).then(data=>{
    const d=data.find(x=>x.id==id);
    if(!d) return;
    selectedBoard=boards.find(b=>b.id===d.boardId);
    document.getElementById('boardSel').value=d.boardId;
    params.wall=d.wall; params.clearance=d.clearance; params.cr=d.cornerRadius;
    document.getElementById('wall').value=d.wall;
    document.getElementById('clearance').value=d.clearance;
    document.getElementById('cr').value=d.cornerRadius;
    placed=d.parts||[];
    renderPlaced(); draw();
    document.getElementById('status').textContent='Loaded '+d.name;
  });
});
