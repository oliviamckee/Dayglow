'use strict';

function stepHint(steps) {
  return steps.length>1?'<small class="stepHint">Hold and drag the dots, or tap for arrows.</small>':'';
}
function stepHandle(steps,k) {
  return steps.length>1?button('reorder',icon('grip',22),'ib grip','Reorder step '+(k+1),k):'<span class="solo"></span>';
}
function stepOptions(k) {
  const grips=modal.querySelectorAll('.grip'),row=grips[k].closest('.step');
  const active=row.querySelector('.stepOptions');
  modal.querySelector('.stepOptions')?.remove();
  if(active) return;
  row.insertAdjacentHTML('beforeend',`<div class="stepOptions">
    ${k?button('up',icon('up',17)+'Move up','soft','',k):''}
    ${k<grips.length-1?button('down',icon('down',17)+'Move down','soft','',k):''}
  </div>`);
  const overlap=row.getBoundingClientRect().bottom-modal.querySelector('.saveBar').getBoundingClientRect().top;
  if(overlap>0) modal.scrollTop+=overlap+8;
}
function moveStep(from,to,focus=false) {
  const chore=panel==='choreEdit',steps=(chore?cleanDraft:draft).steps;
  if(from===to || !steps[from] || !steps[to]) return;
  if(chore) readChore();
  const top=modal.scrollTop;
  steps.splice(to,0,steps.splice(from,1)[0]);
  if(chore) drawChore(); else editor();
  modal.scrollTop=top;
  if(focus) modal.querySelectorAll('.grip')[to].focus();
}

// Capture only on the grip. Inputs and the rest of the editor still scroll normally.
modal.addEventListener('contextmenu',e=>{if(e.target.closest('.grip')) e.preventDefault();});
modal.addEventListener('pointerdown',e=>{
  const grip=e.target.closest('.grip');
  if(!grip || !e.isPrimary || e.button!==0) return;
  const list=grip.closest('.steps'),from=Number(grip.dataset.id);
  const rows=Array.from(list.children),row=rows[from];
  const id=e.pointerId;
  let y=e.clientY,to=from,frame,boxes,centers,scroll;
  grip.setPointerCapture(id);
  const timer=setTimeout(lift,230);
  function lift() {
    if(boxes || !grip.isConnected) return;
    list.querySelector('.stepOptions')?.remove();
    boxes=rows.map(r=>r.getBoundingClientRect());
    centers=rows.map(r=>{
      const b=r.querySelector('.grip').getBoundingClientRect();
      return b.top+b.height/2;
    });
    scroll=modal.scrollTop;
    list.classList.add('dragging');
    row.classList.add('lifted');
    paint();
  }
  function paint() {
    if(!modal.open || !grip.isConnected) return finish(false);
    const bounds=modal.getBoundingClientRect();
    const edge=Math.min(bounds.bottom,modal.querySelector('.saveBar').getBoundingClientRect().top);
    const speed=Math.max(-12,Math.min(12,Math.min(0,y-bounds.top-50)/4+Math.max(0,y-edge+42)/4));
    if(speed && Math.abs(y-e.clientY)>6) modal.scrollTop+=speed;
    const base=boxes[from],delta=y-e.clientY+modal.scrollTop-scroll;
    const center=centers[from]+delta;
    to=centers.reduce((best,mid,i)=>Math.abs(mid-center)<Math.abs(centers[best]-center)?i:best,from);
    const pitch=from===rows.length-1?base.bottom-boxes[from-1].bottom:boxes[from+1].top-base.top;
    rows.forEach((r,i)=>{
      const dy=i===from?delta:i>=to && i<from?pitch:i<=to && i>from?-pitch:0;
      r.style.transform=dy?'translateY('+dy+'px)':'';
    });
    frame=requestAnimationFrame(paint);
  }
  function move(event) {
    if(event.pointerId!==id) return;
    y=event.clientY;
    if(Math.abs(y-e.clientY)>6) lift();
  }
  function end(event) {
    if(event.pointerId!==id) return;
    const commit=event.type==='pointerup' && grip.isConnected && modal.open;
    if(commit && boxes) {
      y=event.clientY;
      cancelAnimationFrame(frame);
      paint();
    }
    finish(commit);
  }
  function finish(commit) {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    grip.removeEventListener('pointermove',move);
    for(const name of ['pointerup','pointercancel','lostpointercapture']) grip.removeEventListener(name,end);
    if(!boxes) return;
    rows.forEach(r=>r.style.transform='');
    row.classList.remove('lifted');
    list.classList.remove('dragging');
    // A long press without a move should not also open the tap controls.
    const swallow=event=>event.stopPropagation();
    grip.addEventListener('click',swallow,{once:true});
    setTimeout(()=>grip.removeEventListener('click',swallow),350);
    if(commit) moveStep(from,to);
  }
  grip.addEventListener('pointermove',move);
  for(const name of ['pointerup','pointercancel','lostpointercapture']) grip.addEventListener(name,end);
});
