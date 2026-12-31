const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const wrap = document.getElementById('canvasWrap');

let boards = [];
let selectedBoard = null;
let scale = 4; // px per mm
let panX = 0, panY = 0;
let viewRot = 0; // degrees
let mirrorX = false, mirrorY = false;
let dragging = false, lastX=0, lastY=0;

const params = {
  wall: 2.0, clearance: 1.5, cr: 3.0, baseH: 12.0, lidH: 8.0, vents: true
};

function syncParams() {
  params.wall = parseFloat(document.getElementById('wall').value);
  params.clearance = parseFloat(document.getElementById('clearance').value);
  params.cr = parseFloat(document.getElementById('cr').value);
  params.baseH = parseFloat(document.getElementById('baseH').value);
  params.lidH = parseFloat(document.getElementById('lidH').value);
  params.vents = document.getElementById('vents').checked;
}

function resize() {
  canvas.width = wrap.clientWidth;
  canvas.height = wrap.clientHeight;
  draw();
}
window.addEventListener('resize', resize);

// load boards
fetch('/api/boards').then(r=>r.json()).then(data=>{
  boards = data;
  const sel = document.getElementById('boardSel');
  data.forEach(b=>{
    const o = document.createElement('option');
    o.value = b.id; o.textContent = b.name + ' ('+b.family+')';
    sel.appendChild(o);
  });
  selectedBoard = data[0];
  sel.value = data[0].id;
  updateInfo();
  resize();
});

document.getElementById('boardSel').addEventListener('change', e=>{
  selectedBoard = boards.find(b=>b.id===e.target.value);
  updateInfo();
  draw();
});

['wall','clearance','cr','baseH','lidH'].forEach(id=>{
  document.getElementById(id).addEventListener('input', ()=>{ syncParams(); draw(); updateDims(); });
});
document.getElementById('vents').addEventListener('change', ()=>{ syncParams(); draw(); });

function updateInfo() {
  if(!selectedBoard) return;
  const b = selectedBoard;
  document.getElementById('boardInfo').textContent =
    `W ${b.width} x H ${b.height} mm | holes ${b.mountHoles.length}`;
}

function compute() {
  if(!selectedBoard) return null;
  const b = selectedBoard;
  const w = params.wall, c = params.clearance;
  const outerW = b.width + 2*c + 2*w;
  const outerH = b.height + 2*c + 2*w;
  const innerW = b.width + 2*c;
  const innerH = b.height + 2*c;
  return {b, outerW, outerH, innerW, innerH};
}

function updateDims() {
  const r = compute();
  if(!r) return;
  const {b, outerW, outerH, innerW, innerH} = r;
  document.getElementById('dims').innerHTML =
    `<div class="dim">Outer: ${outerW.toFixed(1)} x ${outerH.toFixed(1)} mm</div>`+
    `<div class="dim">Inner: ${innerW.toFixed(1)} x ${innerH.toFixed(1)} mm</div>`+
    `<div class="dim">Board: ${b.width} x ${b.height} mm</div>`+
    `<div class="dim">Height base+lid: ${(params.baseH+params.lidH).toFixed(1)} mm</div>`;
}

function toScreen(x,y){ return [x*scale + panX, y*scale + panY]; }

function draw() {
  syncParams();
  const r = compute();
  if(!r) return;
  updateDims();
  const {b, outerW, outerH, innerW, innerH} = r;
  const w = params.wall;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  // view transform (rotate/mirror) around canvas center
  ctx.save();
  const cx = canvas.width/2, cy = canvas.height/2;
  ctx.translate(cx, cy);
  ctx.rotate(viewRot*Math.PI/180);
  ctx.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
  ctx.translate(-cx, -cy);
  // grid
  ctx.strokeStyle = '#2a2a3c';
  ctx.lineWidth = 1;
  const g = 10*scale;
  const startX = panX % g;
  const startY = panY % g;
  for(let x=startX; x<canvas.width; x+=g){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,canvas.height); ctx.stroke(); }
  for(let y=startY; y<canvas.height; y+=g){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(canvas.width,y); ctx.stroke(); }

  // center drawing
  const offX = (canvas.width - outerW*scale)/2 + panX*0; 
  // We'll just draw with pan transform via manual; simpler: compute origin
  const originX = (canvas.width/2) - (outerW*scale/2) + panX;
  const originY = (canvas.height/2) - (outerH*scale/2) + panY;

  function S(x,y){ return [originX + x*scale, originY + y*scale]; }

  // outer
  ctx.strokeStyle = '#cdd6f4'; ctx.lineWidth=2;
  roundRect(S(0,0)[0], S(0,0)[1], outerW*scale, outerH*scale, params.cr*scale);
  // inner
  ctx.strokeStyle = '#89b4fa'; ctx.lineWidth=1; ctx.setLineDash([6,4]);
  roundRect(S(w,w)[0], S(w,w)[1], innerW*scale, innerH*scale, Math.max(params.cr-w,0)*scale);
  ctx.setLineDash([]);
  // board
  const bx = w + params.clearance;
  const by = w + params.clearance;
  ctx.strokeStyle = '#a6e3a1'; ctx.lineWidth=1.5;
  ctx.strokeRect(S(bx,by)[0], S(bx,by)[1], b.width*scale, b.height*scale);
  // holes
  ctx.strokeStyle = '#f38ba8'; ctx.lineWidth=1.5;
  b.mountHoles.forEach(h=>{
    const cx = bx + b.width/2 + h.x;
    const cy = by + b.height/2 + h.y;
    const [sx,sy] = S(cx,cy);
    ctx.beginPath(); ctx.arc(sx,sy, (h.d/2)*scale, 0, Math.PI*2); ctx.stroke();
  });
  // usb cutout
  if(b.usbCutout){
    const c = b.usbCutout;
    let rx,ry,rw,rh;
    switch(c.side){
      case 'bottom': rx=bx+b.width/2-c.width/2+c.offset; ry=by+b.height-1; rw=c.width; rh=c.height+2; break;
      case 'top': rx=bx+b.width/2-c.width/2+c.offset; ry=by-c.height-1; rw=c.width; rh=c.height+2; break;
      case 'left': rx=bx-c.height-1; ry=by+b.height/2-c.width/2+c.offset; rw=c.height+2; rh=c.width; break;
      case 'right': rx=bx+b.width-1; ry=by+b.height/2-c.width/2+c.offset; rw=c.height+2; rh=c.width; break;
    }
    ctx.strokeStyle = '#fab387'; ctx.lineWidth=1.5;
    ctx.strokeRect(S(rx,ry)[0], S(rx,ry)[1], rw*scale, rh*scale);
  }
  // vents
  if(params.vents){
    ctx.strokeStyle = '#585b70'; ctx.lineWidth=1;
    for(let i=0;i<4;i++){
      const vx = w+2; const vy = w+2 + i*3;
      ctx.beginPath(); ctx.moveTo(S(vx,vy)[0], S(vx,vy)[1]); ctx.lineTo(S(vx+innerW-4,vy)[0], S(vx+innerW-4,vy)[1]); ctx.stroke();
    }
  }
  // ruler (mm) along top and left of enclosure
  ctx.strokeStyle='#585b70'; ctx.fillStyle='#a6adc8'; ctx.font='9px monospace'; ctx.lineWidth=1;
  for(let mm=0; mm<=outerW; mm+=5){
    const x=originX+mm*scale;
    ctx.beginPath(); ctx.moveTo(x, originY-12); ctx.lineTo(x, originY-4); ctx.stroke();
    if(mm%10===0) ctx.fillText(mm, x+2, originY-14);
  }
  ctx.beginPath(); ctx.moveTo(originX, originY-12); ctx.lineTo(originX+outerW*scale, originY-12); ctx.stroke();
  for(let mm=0; mm<=outerH; mm+=5){
    const y=originY+mm*scale;
    ctx.beginPath(); ctx.moveTo(originX-12, y); ctx.lineTo(originX-4, y); ctx.stroke();
    if(mm%10===0) ctx.fillText(mm, originX-26, y+3);
  }
  ctx.beginPath(); ctx.moveTo(originX-12, originY); ctx.lineTo(originX-12, originY+outerH*scale); ctx.stroke();
  // labels
  ctx.fillStyle = '#cdd6f4'; ctx.font='12px system-ui';
  ctx.fillText(`Outer ${outerW.toFixed(1)}x${outerH.toFixed(1)} mm`, S(0,-4)[0], S(0,-4)[1]);
  ctx.restore();
}

function roundRect(x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.lineTo(x+w-r,y);
  ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r);
  ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r);
  ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
  ctx.stroke();
}

// pan/zoom
canvas.addEventListener('mousedown', e=>{ dragging=true; lastX=e.clientX; lastY=e.clientY; });
canvas.addEventListener('mousemove', e=>{
  if(dragging){ panX += e.clientX-lastX; panY += e.clientY-lastY; lastX=e.clientX; lastY=e.clientY; draw(); }
});
canvas.addEventListener('mouseup', ()=>dragging=false);
canvas.addEventListener('mouseleave', ()=>dragging=false);
canvas.addEventListener('wheel', e=>{
  e.preventDefault();
  const factor = e.deltaY<0 ? 1.1 : 0.9;
  scale = Math.max(0.5, Math.min(20, scale*factor));
  draw();
},{passive:false});

document.getElementById('zoomIn').addEventListener('click', ()=>{ scale=Math.min(20,scale*1.2); draw(); });
document.getElementById('zoomOut').addEventListener('click', ()=>{ scale=Math.max(0.5,scale/1.2); draw(); });
document.getElementById('rotView').addEventListener('click', ()=>{ viewRot=(viewRot+90)%360; draw(); });
document.getElementById('mirX').addEventListener('click', ()=>{ mirrorX=!mirrorX; draw(); });
document.getElementById('mirY').addEventListener('click', ()=>{ mirrorY=!mirrorY; draw(); });
document.getElementById('resetView').addEventListener('click', ()=>{ scale=4; panX=0; panY=0; viewRot=0; mirrorX=false; mirrorY=false; draw(); });

document.getElementById('exportSvg').addEventListener('click', ()=>{
  syncParams();
  const b = selectedBoard;
  const url = `/api/export/svg?board=${b.id}&wall=${params.wall}&clearance=${params.clearance}&cr=${params.cr}`;
  window.open(url,'_blank');
});

document.getElementById('exportJson').addEventListener('click', ()=>{
  syncParams();
  const r = compute();
  const out = {board: selectedBoard, params, dimensions: {outer:{w:r.outerW,h:r.outerH}, inner:{w:r.innerW,h:r.innerH}}};
  const blob = new Blob([JSON.stringify(out,null,2)], {type:'application/json'});
  const a = document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='enclosure.json'; a.click();
});
