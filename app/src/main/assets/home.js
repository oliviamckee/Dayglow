'use strict';

function newChore(name,steps) {
  return {id:newItem('time').id,name,steps:steps.map(([name,min])=>({name,min})),
    due:'',interval:1,unit:'months',last:''};
}
function scheduleClean(c) {
  c.interval=1;
  c.unit=c.name==='Clean floors'?'weeks':'months';
  if(c.last) c.due=repeatDate(c,c.last);
  else if(c.name==='Bathroom deep clean') c.due=shift(today(),14);
  else if(c.name==='Kitchen deep clean') c.due=shift(today(),28);
  else c.due=repeatDate(c,today());
  return c;
}
function dishwasher() {
  return newChore('Run dishwasher',[['Add detergent and start the dishwasher',2]]);
}
function migrateHome(h) {
  // Keep the old step ID so the learned time follows a shower moved to another routine.
  if(!Array.isArray(h.after)) h.after=[{sid:'home-shower',name:'Take a shower',min:h.shower||15}];
  delete h.shower;
  if(h.version>=2) return;
  // Earlier versions had independent checklist and repeat settings.
  // Keep explicit dates. Only unscheduled cleaning routines need defaults.
  for(const c of h.chores) {
    if(!c.due && c.quick===false) scheduleClean(c);
    delete c.quick;
  }
  if(!h.chores.some(c=>/dish\s*washer/i.test(c.name))) h.chores.push(dishwasher());
  h.version=2;
}

function homeDefaults() {
  return {version:2,paired:false,after:[],chores:[
    newChore('Collect packages',[['Collect packages',5]]),
    newChore('Wash clothes',[['Sort clothes and start a load',5]]),
    newChore('Wash bedding',[['Strip the bed and start the wash',8]]),
    newChore('Tidy the entryway',[
      ['Put away shoes and bags',3],['Sort mail',3],
      ['Sweep the floor',4]
    ]),
    scheduleClean(newChore('Bathroom deep clean',[
      ['Put bath mats and towels in the hamper',3],['Scrub the shower and tub',12],
      ['Clean the mirror, sink and counter',6],['Clean the toilet',5],
      ['Empty the bin and mop the floor',6],['Put out fresh towels',2]
    ])),
    scheduleClean(newChore('Kitchen deep clean',[
      ['Clear dishes and counters',6],['Clean the stovetop and microwave',10],
      ['Wipe cabinet fronts and appliance handles',6],['Wipe counters and scrub the sink',7],
      ['Take out trash and recycling',4]
    ])),
    scheduleClean(newChore('Clean floors',[
      ['Pick up items and move small rugs',4],['Vacuum or sweep the floors',12],
      ['Mop hard floors',10],['Put supplies away',2]
    ])),
    dishwasher()
  ]};
}
function repeatDate(chore,day) {
  if(chore.unit!=='months') return shift(day,chore.interval*(chore.unit==='weeks'?7:1));
  const d=localDay(day),n=d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth()+chore.interval);
  const max=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  d.setDate(Math.min(n,max));
  return ymd(d);
}
function choreDue(c,day=today()) { return Boolean(c.due && c.due<=day); }
function cadence(c) {
  return 'Every '+(c.interval===1?c.unit.slice(0,-1):c.interval+' '+c.unit);
}
function dueText(c,day=today()) {
  return c.due===day?'Due today':c.due<day?'Due since '+shortDate(c.due):'Due '+shortDate(c.due);
}
const homeTime=n=>n<60?n+' min':Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':'');

let homeSelection=new Set(),cleanDraft,origin='';
const findChore=id=>state.home.chores.find(c=>c.id===id);
function scheduledChores() {
  return state.home.chores.filter(c=>c.due).sort((a,b)=>a.due.localeCompare(b.due));
}
function dailyChecks() {return state.home.chores.filter(c=>!c.due);}
function available(c) {return c && (!c.due || choreDue(c));}
function restoreChoices() {
  const saved=state.home.selection;
  homeSelection=new Set(saved?.day===today()?saved.ids.filter(id=>available(findChore(id))):[]);
}
function showerOnly(l) {
  return l.key.startsWith('home-') && l.results.length===1 && l.results[0].shower;
}
function homeResultName(l) {
  return showerOnly(l)?'Shower only':l.key.startsWith('home-') && !l.results.some(s=>s.chore)?'After chores':l.name;
}
function homeLabel(steps) {
  if(!steps.length) return 'Daily chores';
  return steps.length===1 && isShower(steps[0])?'Chores & shower':'Chores + '+steps.length+' step'+(steps.length===1?'':'s');
}
function choreCount(n,after) {
  const extra=after.length===1 && isShower(after[0])?'shower':after.length+' step'+(after.length===1?'':'s');
  return n+' chore'+(n===1?'':'s')+(after.length?' + '+extra:'');
}
function reopenHome(key) {
  const log=state.log[key];
  if(!log || !key.startsWith('home-') || !key.endsWith('@'+today()) || state.run) return;
  log.reopened=true;
  save();render();arrival();
}
function homeRow(day) {
  const current=day===today();
  const run=state.run?.home && state.run.key.endsWith('@'+day)?state.run:null;
  const latest=Object.values(state.log).filter(l=>l.key.startsWith('home-') && l.key.endsWith('@'+day))
    .reverse().sort((a,b)=>b.at-a.at)[0];
  const pending=current && state.home.selection?.day===day &&
    state.home.selection.ids.some(id=>available(findChore(id)));
  // Only the steps started in this session count. Optional chores can all be left out.
  const log=!run && !pending && !latest?.reopened && latest?.results.length?latest:null;
  if(!run && !log && day<today()) return '';
  const due=state.home.chores.filter(c=>choreDue(c,day)).length;
  const complete=log?.done && log.results.every(s=>!s.skip);
  const count=log?new Set(log.results.filter(s=>s.chore).map(s=>s.chore)).size:0;
  const subtitle=run?'Step '+(run.index+1)+' of '+run.steps.length:
    complete && !count?(showerOnly(log)?'Shower':log.results.length+(log.results.length===1?' step':' steps'))+' · '+elapsed(log):
    complete?choreCount(count,log.results.filter(s=>!s.chore)):
    log?log.results.filter(s=>!s.skip).length+' of '+log.results.length+' steps':(due?due+' due · ':'')+homeLabel(state.home.after);
  const action=run?'runner':log?'summary':current?'arrive':'cleaning';
  const label=run?'Resume':complete?'Done':log?'Review':current?'Start':'View';
  const titleAction=complete?action:current&&!run?'arrive':action;
  const symbol=complete?'check':log||(!current&&!run)?'list':'play';
  return `<div class="slot task homeSlot">
    <span class="homeMark">${icon('home',21)}</span><div class="rail"><i></i></div>
    <article class="card arrivalCard art-${routineArt(state.home)}">${scene(routineArt(state.home))}
    ${button(titleAction,'<b>'+afternoonName+'</b><small>'+subtitle+'</small>','cardTitle',complete?afternoonName+' complete · View steps':'Open '+afternoonName,log?.key||'')}
    ${button(action,icon(symbol,14)+label,'pill','',log?.key||'')}</article></div>`;
}
function timeline(entries,day) {
  // Position the untimed check-in ahead of dinner without setting an alarm for it.
  let pos=entries.findIndex(i=>i.kind==='time' && i.name.trim().toLowerCase()==='dinner');
  if(pos<0) pos=entries.findIndex(i=>planOrder(i)>=17*60);
  const cards=entries.map(timeCard);
  const home=homeRow(day);
  if(home) cards.splice(pos<0?cards.length:pos,0,home);
  return cards.join('')||'<p>No plans for this day. Use + to add a time or routine.</p>';
}
function cleaningLink() {
  const list=scheduledChores(),due=list.filter(c=>choreDue(c)).length;
  const hint=due?due+' due now · '+list.length+' scheduled':list.length?
    list.length+' scheduled · Next due '+shortDate(list[0].due):'Set up a recurring clean';
  return button('cleaning',icon('calendar',21)+`<span class="grow"><b>Cleaning schedule</b>
    <small class="${due?'dueNow':''}">${hint}</small></span>`+icon('right',17),'scheduleLink');
}
function showCleaning() {
  const list=scheduledChores();
  show('cleaning','Cleaning schedule',`
    <p>These appear in your afternoon routine when due. Finishing early moves the next due date.</p>
    ${list.map(c=>{
      const label=choreDue(c)?'Do now':'Do early';
      const info=`<span class="grow"><b>${esc(c.name)}</b><small>${cadence(c)}</small>
        <small class="${choreDue(c)?'dueNow':''}">${dueText(c)}</small></span>`;
      return `<div class="line cleanLine">${button('choreEdit',info+icon('edit',17),'grow editLine','Edit '+c.name,c.id)}
        ${button('cleanPreview',label,'soft',label+' · '+c.name,c.id)}</div>`;
    }).join('')}
    ${button('cleanNew',icon('plus',17)+'Schedule a clean','wide soft')}
    ${list.length?button('choosePastClean',icon('history',17)+'Log a past clean','wide link'):''}`);
}
function showAfternoon() {
  const h=state.home;
  show('afternoon',afternoonName,`
    ${artPicker(h)}
    <h3 class="choreHeading">Daily chores</h3>
    <p>Tap a chore to edit it. You’ll choose which ones to do when you get home.</p>
    ${dailyChecks().map(c=>button('choreEdit',`<span class="grow"><b>${esc(c.name)}</b></span>
      <small>${duration(c)} min</small>`+icon('edit',17),'line editLine','Edit '+c.name,c.id)).join('')}
    ${button('choreNew',icon('plus',17)+'Add a daily chore','link')}
    <div class="libraryGroup">
    ${afterLink(h.after)}
    ${cleaningLink()}
    ${button('arrivalSettings',icon('home',20)+'<span class="grow"><b>Samsung arrival shortcut</b></span>'+icon('right',17),'scheduleLink')}</div>
    ${button(state.run?.home?'runner':'arrive',icon('play',15)+(state.run?.home?'Resume':'Choose today’s chores'),'wide green')}`);
}
function afterLink(steps) {
  const hint=steps.length?steps.map(s=>isShower(s)?'Shower':esc(s.name)).join(' · '):'Add personal care or other steps';
  return button('editAfter',icon('heart',19)+`<span class="grow"><b>After chores</b><small>${hint}</small></span>`+
    (steps.length?`<small>${minutesFor(steps)} min</small>`:'')+icon('edit',17),'scheduleLink');
}
function arrival() {
  if(state.run) {
    show('busy','Routine in progress',`<p>Finish or end ${esc(state.run.name)} before starting another routine.</p>`+
        button('runner','Continue','wide green'));
    return;
  }
  restoreChoices();
  const h=state.home;
  const row=c=>`<div class="choiceLine">
    <label class="choice">
      <input type="checkbox" data-choose="${c.id}" ${homeSelection.has(c.id)?'checked':''}>
      <span class="grow"><b>${esc(c.name)}</b>${c.due?`<small class="due">${dueText(c)}</small>`:c.last?`<small>Last done ${shortDate(c.last)}</small>`:''}</span>
      <small>${duration(c)} min</small></label>
    ${button('choreEdit',icon('edit',17),'ib','Edit '+c.name,c.id)}</div>`;
  const checks=dailyChecks(),due=scheduledChores().filter(c=>choreDue(c));
  show('arrive',afternoonName,`
    ${checks.length?`<h3 class="choreHeading">${icon('list',19)}Daily chores</h3>
      <p>Pick what needs doing today. Leave the rest unchecked.</p>${checks.map(row).join('')}`:''}
    ${due.length?`<h3 class="choreHeading due">${icon('calendar',19)}Cleaning due</h3>
      <p>These stay on the list until you finish them.</p>${due.map(row).join('')}`:''}
    ${afterLink(h.after)}
    <div class="actions">${button('choreNew',icon('plus',16)+'Add chore','link')}${button('afternoon',icon('sliders',16)+'Manage chores','link')}</div>
    <div class="arrivalFoot" aria-live="polite"><small id="selectedCount"></small>
    ${button('startHome','','wide green')}</div>`);
  updateArrival();
}
function chosenChores() {
  return [...dailyChecks(),...scheduledChores()].filter(c=>homeSelection.has(c.id) && available(c));
}
function choreSteps(c) {
  return c.steps.map(s=>({...s,chore:c.id,group:c.name}));
}
function arrivalSteps() {
  return [...chosenChores().flatMap(choreSteps),...state.home.after.map(s=>({...s,shower:isShower(s)}))];
}
function updateArrival() {
  const steps=arrivalSteps(),n=chosenChores().length,only=steps.length===1 && steps[0].shower;
  $('#selectedCount').textContent=n?choreCount(n,state.home.after):only?'No chores selected · Shower only':
    steps.length?'After chores only':'Choose a chore or add a step';
  const start=modal.querySelector('[data-act="startHome"]');
  start.disabled=!steps.length;
  start.textContent=steps.length?(only?'Start shower':'Start checklist')+' · '+homeTime(minutesFor(steps)):'Start checklist';
}
function updateChoice(id,checked) {
  if(checked) homeSelection.add(id);else homeSelection.delete(id);
  state.home.selection={day:today(),ids:[...homeSelection]};
  save();
  updateArrival();
}
function startHome() {
  if(state.run) return arrival();
  // Snapshot the visible picker so no delayed input event can drop a selection.
  homeSelection=new Set([...modal.querySelectorAll('[data-choose]:checked')].map(el=>el.dataset.choose));
  const steps=arrivalSteps();
  if(!steps.length) return updateArrival();
  delete state.home.selection;homeSelection.clear();
  const item={id:'home-'+newItem('time').id,name:afternoonName,steps};
  state.run={...begin(item,today()),home:true};
  save();go('Timer');
}
function finishChore(c,day=today()) {
  if(c.last && day<c.last) return;
  c.last=day;
  if(c.due) c.due=repeatDate(c,c.last);
  const saved=state.home.selection;
  if(saved) saved.ids=saved.ids.filter(id=>id!==c.id);
}
function recordChoreStep(r) {
  const s=r.results[r.results.length-1];
  if(!s?.chore || r.steps.slice(r.index).some(step=>step.chore===s.chore)) return;
  if(r.results.some(x=>x.chore===s.chore && x.skip)) return;
  const c=findChore(s.chore);
  if(!c) return;
  finishChore(c);
  if(c.due) {s.nextDue=c.due;s.completedDay=c.last;}
}
function extraCleans(r) {
  if(!r.home && !get(r.key.split('@')[0])?.onDemand) return [];
  return scheduledChores().filter(c=>!r.steps.some(s=>s.chore===c.id));
}
function chooseClean() {
  show('chooseClean','Add a clean',`<p>Start a clean now, then return to your current step. This only changes today’s checklist.</p>
    ${extraCleans(state.run).map(c=>button('cleanPreview',`<span class="grow"><b>${esc(c.name)}</b>
      <small>${duration(c)} min · ${dueText(c)}</small></span>${icon('right',18)}`,'line','',c.id)).join('')}`);
}
function cleanPreview(c) {
  const r=state.run;
  if(r && !extraCleans(r).includes(c)) {
    show('busy','Routine in progress',`<p>Finish or end ${esc(r.name)} before starting a separate clean.</p>`+
      button('runner','Continue','wide green'));
    return;
  }
  show('cleanPreview',c.name,`<p>${cadence(c)} · ${dueText(c)} · ${duration(c)} min</p>
    ${c.steps.map((s,k)=>`<div class="line"><small>${k+1}</small><b class="grow">${esc(s.name)}</b><small>${minutesFor([s])} min</small></div>`).join('')}
    <p>Finish all the steps today and the next clean will be due <b>${shortDate(repeatDate(c,today()))}</b>.</p>
    ${r?`<p>After this clean you’ll return to ${esc(r.name)}.</p>`:''}
    ${button('startClean',icon('play',16)+(r?.paused?'Add and resume':r?'Add and start now':'Start clean'),'wide green','',c.id)}
    ${c.last===today()?'<p>Already counted today.</p>':button('logClean','Already did this today','wide soft','',c.id)}
    ${button('pastClean',icon('calendar',17)+'Log a past clean','wide link','',c.id)}`);
}
function startClean(c) {
  const r=state.run;
  const clean=begin({id:'clean-'+c.id,name:c.name,onDemand:true,steps:choreSteps(c)},today());
  if(r) {
    if(!extraCleans(r).includes(c)) return;
    if(r.paused) togglePause(r);
    else accountForTime(r);
    r.steps.splice(r.index,0,...clean.steps);
  } else state.run=clean;
  save();go('Timer');
}
function pastClean(c) {
  const last=shift(today(),-1);
  show('pastClean','Log a past clean',`<form data-chore="${esc(c.id)}">
    <h3>${esc(c.name)}</h3>
    <label>When did you finish?<input type="date" name="completed" required min="1900-01-01" max="${last}" value="${last}"></label>
    <p id="cleanDateNote" aria-live="polite"></p>
    <button type="submit" class="wide green">Log clean</button></form>`);
  previewCleanDate(modal.querySelector('[name=completed]'));
}
function previewCleanDate(input) {
  const c=findChore(input.form.dataset.chore),day=input.value;
  const duplicate=day===c.last || Object.values(state.log).some(l=>
    (l.manual && l.key.startsWith('clean-'+c.id+'@'+day+'@')) ||
    l.results.some(s=>s.chore===c.id && s.nextDue && (s.completedDay||ymd(new Date(l.at)))===day));
  const valid=input.validity.valid && day<today();
  $('#cleanDateNote').textContent=!valid?'Choose a date before today.':duplicate?'Already logged for this day.':
    c.last>day?'A more recent clean sets the next date. It stays '+shortDate(c.due)+'.':
    'Next due '+shortDate(repeatDate(c,day))+' · '+cadence(c).toLowerCase()+' from completion.';
  input.form.querySelector('button').disabled=!valid||duplicate;
  return valid&&!duplicate;
}
function logClean(c,day=today()) {
  if(c.last===day || state.run?.steps.some(s=>s.chore===c.id)) return;
  const key=itemKey({id:'clean-'+c.id},day)+'@'+newItem('time').id;
  finishChore(c,day);
  state.log[key]={key,name:c.name,results:[],at:day===today()?Date.now():+localDay(day),done:true,manual:true,nextDue:c.due};
  save();render();
  show('counted',c.name,`<p>Logged for ${day===today()?'today':shortDate(day)}. Next due <b>${shortDate(c.due)}</b>.</p>`+
    button('close','Done','wide green'));
}

function arrivalSettings() {
  origin=panel;
  const h=state.home;
  show('arrivalSettings','Samsung arrival shortcut',`<form>
    <label class="syncToggle"><span class="grow">Only after school or work</span><input type="checkbox" name="paired" role="switch" ${h.paired?'checked':''}></label>
    <p>In Modes and Routines, run “Leaving school or work” at departure and “Arrive home” on arrival. With this switch on, the home shortcut needs a departure in the last 24 hours. You can always start the afternoon routine yourself.</p>
    <button class="wide green" type="submit">Save</button></form>`);
}
function choreEdit(id,scheduled=false) {
  origin=panel;
  cleanDraft=id?copy(findChore(id)):newChore('',[['',5]]);
  if(scheduled) cleanDraft.due=tab==='Plan' && date>today()?date:today();
  drawChore();
}
function drawChore() {
  const c=cleanDraft;
  show('choreEdit',findChore(c.id)?'Edit task':c.due?'Schedule a clean':'New daily chore',`<form>
    <label>Name<input name="title" maxlength="54" value="${esc(c.name)}" required></label>
    <label>Show in afternoon routine<select name="mode">${option(0,+!!c.due,'Every day as an optional check')}${option(1,+!!c.due,'Only when due')}</select></label>
    ${c.due?`<div class="pair"><label>Every<input type="number" name="interval" min="1" max="365" inputmode="numeric" required value="${c.interval}"></label>
    <label>Unit<select name="unit">${['days','weeks','months'].map(unit=>option(unit,c.unit,unit)).join('')}</select></label></div>
    <label>Next due<input type="date" name="due" required min="1900-01-01" max="9999-12-31" value="${c.due}"></label>
    <p>Stays due until you finish every step. The next interval starts when you finish.</p>`:'<p>Choose it on days you need it. Skipping it never makes it overdue.</p>'}
    <h3>Steps</h3><p>Set a starting time for each step. After you check it off, Dayglow uses your average.</p>
    ${c.steps.map((s,k)=>`<div class="stepEdit"><div class="step">
      <textarea rows="1" name="task${k}" aria-label="Step ${k+1}" maxlength="78" required>${esc(s.name)}</textarea>
      <input name="time${k}" type="number" aria-label="Step ${k+1} minutes" min="1" max="240" inputmode="numeric" required value="${s.min}"><small>min</small>
      ${k?ib('choreUp','up','Move step up',k):'<span></span>'}
      ${c.steps.length>1?ib('choreRemove','close','Remove step',k):''}</div>${learned(s)?averageLine(s):''}</div>`).join('')}
    ${button('choreStep',icon('plus',17)+'Add step','link')}
    <div class="saveBar"><small id="choreError">Estimated · ${duration(c)} min</small><button type="submit" class="green">Save</button></div>
    ${findChore(c.id)?button('choreDelete','Delete task','wide danger'):''}
    </form>`);
  modal.querySelectorAll('textarea').forEach(fitStep);
}
function fitStep(field) {
  field.style.height='auto';
  field.style.height=(field.scrollHeight+2)+'px';
}
function readChore() {
  const c=cleanDraft,f=new FormData(modal.querySelector('form'));
  c.name=f.get('title').trim();
  if(f.has('interval')) {c.interval=Number(f.get('interval'));c.unit=f.get('unit');}
  c.due=f.get('mode')==='1'?(f.get('due')||(tab==='Plan' && date>today()?date:today())):'';
  c.steps.forEach((s,k)=>{
    s.name=f.get('task'+k).trim();
    s.min=Number(f.get('time'+k))||'';
  });
}
function homeSubmit(e) {
  if(panel==='pastClean') {
    const input=e.target.elements.completed;
    if(previewCleanDate(input)) logClean(findChore(e.target.dataset.chore),input.value);
    return;
  }
  if(panel==='arrivalSettings') {
    state.home.paired=e.target.elements.paired.checked;
    save();return showAfternoon();
  }
  readChore();
  const c=cleanDraft;
  if(!c.name||c.steps.some(s=>!s.name)) {
    $('#choreError').textContent='Name the task and its steps.';return;
  }
  if(state.run?.steps.some(s=>s.chore===c.id)) {
    $('#choreError').textContent='End the current routine before editing this task.';return;
  }
  const existing=findChore(c.id);
  if(existing) Object.assign(existing,c);else state.home.chores.push(c);
  if(!available(c) && state.home.selection)
    state.home.selection.ids=state.home.selection.ids.filter(id=>id!==c.id);
  save();render();if(origin==='arrive') arrival();else if(c.due) showCleaning();else showAfternoon();
}
function homeInput(input) {
  if(panel==='pastClean') return previewCleanDate(input);
  if(input.tagName==='TEXTAREA') fitStep(input);
  if(panel==='choreEdit' && input.type==='number') {
    const step=cleanDraft.steps[Number(input.name.slice(4))];
    if(input.name.startsWith('time') && step) step.min=Number(input.value);
    $('#choreError').textContent='Estimated · '+duration(cleanDraft)+' min';
  }
  if(input.dataset.choose) {
    updateChoice(input.dataset.choose,input.checked);
  } else if(panel==='choreEdit' && input.name==='mode') {
    readChore();drawChore();
  }
}
function homeAction(action,id) {
  switch(action) {
    case 'chooseClean':return chooseClean();
    case 'choosePastClean':return show('choosePastClean','Which clean did you finish?',
      scheduledChores().map(c=>button('pastClean',`<span class="grow">${esc(c.name)}<small>${dueText(c)}</small></span>`+icon('right',17),'line','',c.id)).join(''));
    case 'afternoon':return showAfternoon();
    case 'cleanPreview':return cleanPreview(findChore(id));
    case 'startClean':return startClean(findChore(id));
    case 'logClean':return logClean(findChore(id));
    case 'pastClean':return pastClean(findChore(id));
    case 'arrive': return arrival();
    case 'reopenHome': return reopenHome(id);
    case 'cleaning': return showCleaning();
    case 'arrivalSettings':return arrivalSettings();
    case 'editAfter':return edit({afterChores:true,kind:'routine',name:'After chores',steps:state.home.after});
    case 'cleanNew':return choreEdit('',true);
    case 'choreNew':case 'choreEdit':return choreEdit(id);
    case 'startHome':return startHome();
    case 'choreUp':case 'choreRemove':case 'choreStep': {
      const k=Number(id),top=modal.scrollTop;
      readChore();
      const list=cleanDraft.steps;
      if(action==='choreStep') list.push({name:'',min:5});
      if(action==='choreRemove') list.splice(k,1);
      if(action==='choreUp') [list[k-1],list[k]]=[list[k],list[k-1]];
      drawChore();modal.scrollTop=top;
      if(action==='choreStep') modal.querySelector('[name="task'+(list.length-1)+'"]').focus();
      break;
    }
    case 'choreDelete':
      if(state.run?.steps.some(s=>s.chore===cleanDraft.id)) {
        $('#choreError').textContent='End the current routine before deleting this task.';return;
      }
      return show('choreDelete','Delete this task?',`<p>${esc(cleanDraft.name)} and its schedule will be removed. Past results stay in history.</p>`+button('choreConfirm','Delete','wide danger')+button('keepChore','Keep task','wide soft'));
    case 'keepChore':return drawChore();
    case 'choreConfirm':
      state.home.chores=state.home.chores.filter(c=>c.id!==cleanDraft.id);
      save();render();return origin==='arrive'?arrival():origin==='cleaning'?showCleaning():showAfternoon();
  }
}
function arriveFromShortcut() {
  if(panel==='arrive') return true;
  if(tab==='Timer') return false;
  if(modal.open) return;
  date=today();go('Plan');
  arrival();
  return !state.run;
}
