'use strict';

const medById=id=>state.meds.items.find(m=>m.id===id);
const medSchedule=day=>plan(state,day,state.meds.items);
const noticeTime=m=>{
  if(!m.goalAt) return clock(m.minute-m.lead);
  const at=new Date(m.goalAt-m.lead*60000);
  return clock(at.getHours()*60+at.getMinutes());
};
const medKey=()=> 'med-'+newItem('time').id;

// Keep the calendar date in the key (the same one used by Android). During
// the night show the previous evening before today's morning/afternoon rows.
const evening=m=>m.goalNight || dayMinute(m.minute)>=16*60;
const lateNight=()=>new Date().getHours()<4 && !state.wakeLog[today()];
function careRows() {
  const day=today(),previous=shift(day,-1);
  const rows=d=>medSchedule(d).map(m=>({...m,day:d}));
  return lateNight()?[...rows(previous).filter(evening),...rows(day).filter(m=>!evening(m))]:rows(day);
}
function connectMorning(data) {
  if(data.meds.stepLinksIntroduced) return;
  data.meds.stepLinksIntroduced=true;
  const wake=data.items.find(i=>i.wake);
  if(!wake) return;
  const candidates=data.meds.items.filter(m=>m.link===wake.id && !m.gap);
  const steps=data.items.filter(i=>i.kind==='routine' && !i.onDemand && i.link===wake.id)
    .flatMap(i=>i.steps)
    .filter(s=>/^take (my )?(meds|morning medication)$/i.test(s.name.trim()));
  if(candidates.length===1 && steps.length===1 && !candidates[0].stepId &&
     /^take (my )?(morning )?(meds|medication)$/i.test(candidates[0].name.trim()))
    candidates[0].stepId=steps[0].sid;
}
function stepCare(run,step) {
  if(!step.sid) return;
  const m=state.meds.items.find(m=>m.stepId===step.sid);
  if(!m) return;
  const day=run.key.split('@')[1];
  // An old unfinished session must never mark a new day's dose.
  const row=careRows().find(row=>row.id===m.id && row.day===day);
  if(!row) return {m};
  const key=itemKey(m,day);
  return {m,key,entry:state.meds.checks[key]};
}
function checkEntry(m,source) {
  const now=new Date();
  return {name:m.name,at:+now,minute:now.getHours()*60+now.getMinutes(),source};
}
function checkTime(entry,day) {
  const actual=ymd(new Date(entry.at));
  const source=entry.source==='notification'?' · Notification':entry.source==='routine'?' · Routine':'';
  return (entry.source==='manual'?'Logged for ':'Checked at ')+clock(entry.minute)+(actual===day?'':' on '+shortDate(actual))+source;
}
function misplaced(key,entry) {
  if(!entry || entry.minute>=240) return false;
  const [id,day]=key.split('@'),previous=shift(day,-1);
  return ymd(new Date(entry.at))===day &&
    !state.meds.checks[id+'@'+previous] &&
    medSchedule(day).some(m=>m.id===id && evening(m)) &&
    medSchedule(previous).some(m=>m.id===id && evening(m));
}
function moveCare(key) {
  readCareChecks();
  const checks=state.meds.checks,entry=checks[key];
  if(!misplaced(key,entry)) {render();return;}
  const [id,day]=key.split('@'),previous=shift(day,-1),dest=id+'@'+previous;
  checks[dest]=entry;
  delete checks[key];
  if(!save('move:'+key)) {
    checks[key]=entry;delete checks[dest];readCareChecks();
  } else toast('Check moved to '+shortDate(previous));
  closeSheet();render();
}

function newMed(name='',base=null,gap=0,notify=false) {
  return {...newItem('med',name,base?.time??540),id:medKey(),link:base?.id||'',
    gap,relation:gap?'before':'after',lead:notify?0:-1};
}
function initialMeds(data) {
  const dinner=data.items.find(t=>t.kind==='time' && t.name.trim().toLowerCase()==='dinner');
  const feed={...newItem('time','Pet feeding',dinner?.time??dinnerDefault),id:'feeding',link:dinner?.id||''};
  return {feed,checks:{},items:[]};
}
function readCareChecks() {
  if(native?.checks) state.meds.checks=JSON.parse(native.checks());
}
function careChecked() {
  readCareChecks();
  if(tab==='Meds'||tab==='Timer') render();
  if(panel==='medLog') medLog();
}
function defaultAction(m) {
  return m.name.startsWith('Take my ')?'Taken':'Done';
}
function compileMeds(data) {
  const {feed,items}=data.meds;
  const meal=data.items.find(i=>i.id===feed.link);
  if(meal) {feed.time=meal.time;feed.days=meal.days;feed.once=meal.once;}
  for(const m of items) {
    if(!m.actionLabel) m.actionLabel=defaultAction(m);
    calculate(m,m.link===feed.id?[feed]:data.items);
    if(m.wind) {
      const wind=data.items.find(i=>i.id===m.wind && !i.onDemand && i.link===m.link && i.relation==='before');
      if(wind) m.lead=duration(wind)+wind.gap;
      else delete m.wind;
    }
    const linked=m.link===feed.id?meal:data.items.find(i=>i.id===m.link);
    const dinner=linked?.name.trim().toLowerCase()==='dinner';
    m.notice=m.wind?(data.items.find(i=>i.id===m.wind)?.name==='Evening routine'?'Time for your evening routine':'Time for your routine'):m.lead>0?'Upcoming care reminder':
      dinner && m.gap===0?'Dinner time':dinner && m.relation==='before'?'Before dinner':
      m.link===feed.id?(m.gap?'Before feeding time':'Feeding time'):'Dayglow reminder';
  }
}
function routineAlert(m) {
  if(m.lead<0) return 'No alert';
  return 'Alert at '+noticeTime(m)+(m.wind?' · '+(get(m.wind)?.name||'Routine'):'');
}
function medTiming(m) {
  const base=m.link==='feeding'?state.meds.feed:get(m.link);
  if(!base) return 'Fixed time';
  if(!m.gap) return base.name;
  return (m.gap===60?'1 hour':m.gap+' min')+' '+m.relation+' '+base.name;
}
function medStatus() {
  if(!native || !state.meds.items.some(m=>m.lead>=0)) return '';
  if(!native.allowed()) return button('enable',icon('bell',18)+'Allow phone notifications','wide soft');
  return native.precise()?'':button('precise','Allow precise alarms for timely alerts','wide soft');
}
function medView() {
  readCareChecks();
  if(!state.meds.items.length) return `<div class="top"><h1>Meds & care</h1>${button('medLog',icon('history',17)+'Care log','link')}</div>
    <section class="emptyHistory"><span class="chip">${icon('meds')}</span><h3>Set up your first check-in</h3>
    <p>Choose a time or link a care item to a meal, wake-up or bedtime. Phone alerts are off until you choose one.</p>
    ${button('medNew',icon('plus',17)+'Add a care item','green')}</section>`;
  const day=today(),list=careRows(),{checks,feed}=state.meds;
  const groups=new Map();
  for(const m of list) {
    const key=planOrder(m);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(m);
  }
  const done=list.filter(m=>checks[itemKey(m,m.day)]).length;
  const groupCard=([minute,rows])=>{
    const first=rows[0], alerts=rows.filter(m=>m.lead>=0);
    const meals=[...new Set(rows.map(m=>m.link==='feeding'?feed.link:m.link))].map(get)
      .filter(i=>isMeal(i)&&i.minute===first.minute&&first.day<=day&&scheduledOn(i,first.day));
    const label=meals.length===1?meals[0].name:medTiming(rows.find(m=>m.link!=='feeding')||first);
    const mealControl=i=>mealButton(i,first.day)||button('meal','Log meal','link','',itemKey(i,first.day));
    const mixed=rows.some(m=>m.lead!==first.lead || m.wind!==first.wind);
    const hint=!mixed && (first.wind || first.lead>0)?routineAlert(first):'';
    return `<section class="careCard"><header><div class="grow"><b>${clock(minute)}</b>
      <small>${first.day!==day?'Last night · ':nextDayLabel(first)}${esc(label)}</small></div>
      ${!alerts.length?'<small>No alert</small>':mixed?'':'<span role="img" aria-label="Alert enabled">'+icon('bell',17)+'</span>'}
      ${meals.length===1?mealControl(meals[0]):''}</header>
      ${meals.length>1?meals.map(i=>`<div class="careMeal">${icon('meal',16)}<b class="grow">${esc(i.name)}</b>${mealControl(i)}</div>`).join(''):''}
      ${rows.map(m=>{
        const key=itemKey(m,m.day),entry=checks[key];
        return `<div class="careRow" id="row-${m.id}">
          <label class="choice"><input type="checkbox" data-med="${key}" ${entry?'checked':''}>
          <span class="grow">${esc(m.name)}${mixed?'<small>'+esc(routineAlert(m))+'</small>':''}${entry?`<small>${checkTime(entry,m.day)}</small>`:''}</span></label>
          ${button('medEdit',icon('edit',17),'ib','Edit '+m.name,m.id)}</div>
          ${misplaced(key,entry)?button('medMove','Was this for last night?','link careMove','',key):''}`;
      }).join('')}
      ${hint?`<small class="careHint">${esc(hint)}</small>`:''}</section>`;
  };
  return `<div class="top addHere"><h1>Meds & care</h1>${ib('medNew','plus','Add a care item')}</div>
    <div class="careTools">
      ${button('medPast',icon('clock',16)+'Log past dose','link')}
      ${button('medLog',icon('history',16)+'Care log','link')}
      ${button('medSettings',icon('bell',16)+'Alerts','link')}
    </div>
    <header class="careToday"><b>Today · ${shortDate(day)}</b><small>${done} of ${list.length} checked</small></header>
    <div class="careProgress"><span style="width:${done/(list.length||1)*100}%"></span></div>
    ${lateNight()?'<p>Last night’s evening items stay here until 4 AM or your wake-up check-in.</p>':''}
    ${medStatus()}
    ${[...groups].map(groupCard).join('')||'<p>Nothing scheduled today. Open Alerts to see all your items.</p>'}
    ${button('medFeed',icon('meal',19)+`<span class="grow">${esc(feed.name)}<small>${feed.link?'Same as '+esc(get(feed.link)?.name):'Separate time'} · ${clock(feed.time)}</small></span>`+icon('right',17),'homeBanner')}`;
}
function medSettings() {
  const {feed,items}=state.meds;
  const list=medSchedule(today());
  show('medSettings','Meds & care alerts',`<p>Care items at the same time share a notification. Meal reminders stay separate. Tap an item to change its alert.</p>
    ${medStatus()}
    ${button('medFeed',icon('meal',19)+`<span class="grow">${esc(feed.name)}<small>${feed.link?'Same as '+esc(get(feed.link)?.name):'Separate time'} · ${clock(feed.time)}</small></span>`+icon('right',17),'homeBanner')}
    ${items.map(m=>list.find(i=>i.id===m.id)||m).map(m=>button('medEdit',
      `<span class="grow"><b>${esc(m.name)}</b><small>${esc(medTiming(m))} · ${esc(routineAlert(m))}</small></span>`+
      (m.lead>=0?icon('bell',16):'')+icon('right',16),'line','',m.id)).join('')}
    ${button('medNew',icon('plus',16)+'Add an item','wide soft')}
    ${native?button('settings','Phone notification settings','wide link'):''}`);
}
function medLog() {
  readCareChecks();
  const history=Object.entries(state.meds.checks).sort((a,b)=>b[1].at-a[1].at);
  show('medLog','Care log',(state.meds.items.length?button('medPast',icon('clock',17)+'Log a past dose','wide green'):'')+
    (history.map(([key,entry])=>
    `<div class="line"><span class="grow"><b>${esc(entry.name)}</b><small>${shortDate(key.split('@')[1])} · ${checkTime(entry,key.split('@')[1])}</small>
      ${misplaced(key,entry)?button('medMove','Move to previous evening','link','',key):''}</span>
      ${medById(key.split('@')[0])?ib('medPast','edit','Edit check-in for '+entry.name,key):icon('check',18)}</div>`
  ).join('')||'<p>Items you check off will appear here.</p>'));
}

function pastCare(key='') {
  readCareChecks();
  const old=state.meds.checks[key],id=key.split('@')[0];
  if(key && !old) return medLog();
  const day=old?ymd(new Date(old.at)):today();
  show('medPast',old?'Edit check-in':'Log a past dose',`<form data-key="${esc(key)}" data-at="${old?.at||''}">
    <label>Medication or care item<select name="item" required ${old?'disabled':''}>
      ${option('',id,'Choose an item')+state.meds.items.map(m=>option(m.id,id,m.name)).join('')}
    </select></label>
    <label>Actual date<input name="actualDay" type="date" min="1900-01-01" max="${today()}" value="${day}" required></label>
    <label>Actual time<input name="actualTime" type="time" value="${old?inputTime(old.minute):''}" required></label>
    <label id="doseDay" hidden>Counts toward<select name="whichDay"></select></label>
    <p id="doseNote" aria-live="polite"></p>
    <button class="wide green" type="submit">Save check-in</button>
    ${old?button('medForget','Remove check-in','wide danger','',key):''}
    ${button('medLog','Back to log','wide link')}</form>`);
  pastCareFields(true);
}
function pastCareFields(reset=false) {
  const form=modal.querySelector('form'),f=form.elements;
  const m=medById(f.namedItem('item').value),day=f.actualDay.value,time=f.actualTime.value;
  const minute=f.actualTime.valueAsNumber/60000,at=new Date(day+'T'+time);
  const valid=day && time && f.actualDay.validity.valid && ymd(at)===day && at.getHours()*60+at.getMinutes()===minute;
  const night=valid && m && minute<240 && evening(m);
  $('#doseDay').hidden=!night;
  if(night && (reset || !f.whichDay.value)) {
    const previous=shift(day,-1);
    const selected=form.dataset.key.split('@')[1]===day?day:previous;
    f.whichDay.innerHTML=option(previous,selected,shortDate(previous)+' · Previous evening')+option(day,selected,shortDate(day)+' · Same day');
  }
  const target=night?f.whichDay.value:day;
  const to=m && itemKey(m,target),from=form.dataset.key;
  let error='';
  if(!m || !time || !day) error='Choose the item and when you actually completed it.';
  else if(!valid || +at>Date.now()) error='Choose a valid date and time in the past.';
  else if((to!==from && state.meds.checks[to]) || Object.entries(state.meds.checks).some(([k,v])=>
    k!==from && k.startsWith(m.id+'@') && Math.floor(v.at/60000)===Math.floor(+at/60000)))
    error='Already logged. Edit the existing check-in in the care log.';
  $('#doseNote').textContent=error || 'This checks off just this item for '+shortDate(target)+', '+target.slice(0,4)+'. Your schedule stays the same.';
  form.querySelector('[type=submit]').disabled=!!error;
  if(!error) return {to,entry:{name:m.name,at:+at,minute,source:'manual'}};
}
function savePastCare(from,at,to,entry) {
  readCareChecks();
  const checks=state.meds.checks,old=checks[from];
  if((from && old?.at!==at) || (to && from!==to && checks[to])) {
    medLog();return;
  }
  if(from) delete checks[from];
  if(to) checks[to]=entry;
  if(!save('history:'+JSON.stringify({from,at,to}))) {
    if(to) delete checks[to];
    if(from) checks[from]=old;
    readCareChecks();
    return show('medConflict','Check-in not saved','<p>Review the latest entries before trying again.</p>'+button('medLog','Review log','wide green'));
  }
  render();medLog();
}

let medOrigin='';
function medFeed() {
  const f=state.meds.feed;
  const times=state.items.filter(i=>i.kind==='time' && !i.wake);
  show('medFeed','Feeding time',`<form>
    <label>Name<input required name="name" value="${esc(f.name)}" maxlength="45"></label>
    <label>Schedule<select name="link">${times.map(t=>option(t.id,f.link,'Same as '+t.name)).join('')}${option('',f.link,'Separate time')}</select></label>
    <label id="fixedTime">Feeding time<input name="time" type="time" value="${inputTime(f.time)}" required></label>
    <p>These items move together when you change feeding time.</p>
    ${state.meds.items.filter(m=>m.link===f.id).map(m=>`<div class="line"><span class="grow">${esc(m.name)}<small>${m.gap?m.gap+' min '+m.relation:'At feeding time'}</small></span></div>`).join('')}
    <button type="submit" class="wide green">Save</button></form>`);
  medFields();
}
function medEdit(id) {
  const m=medById(id)||newMed();
  const times=[...state.items.filter(i=>i.kind==='time'),state.meds.feed];
  const winds=state.items.filter(i=>i.kind==='routine'&&!i.onDemand&&i.link&&i.relation==='before');
  const timing=m.gap?m.relation:'at';
  const routines=state.items.filter(i=>i.kind==='routine'&&!i.onDemand);
  const used=new Set(state.meds.items.filter(other=>other.id!==id).map(other=>other.stepId));
  const alert=m.wind|| (m.lead<0?'off':m.lead===0?'at':'early');
  show('medEdit',id?'Edit care item':'New care item',`<form data-id="${id}">
    <label>What to check off<input name="name" maxlength="70" required value="${esc(m.name)}" placeholder="Medication, supplement or task"></label>
    <label>Schedule<select name="link">${option('',m.link,'Fixed time')+times.map(t=>option(t.id,m.link,t.name)).join('')}</select></label>
    <label id="fixedTime">Time<input type="time" required name="time" value="${inputTime(m.time)}"></label>
    <div class="pair" id="relativeTime"><label>When<select name="relation">
      ${option('at',timing,'At this time')+option('before',timing,'Before')+option('after',timing,'After')}</select></label>
      <label id="offset">Minutes<input type="number" name="gap" value="${m.gap||60}" min="1" max="720" required></label></div>
    <label>Also check off from a routine<select name="stepId">
      ${option('',m.stepId,'No linked step')}
      ${routines.map(i=>`<optgroup label="${esc(i.name)}">${i.steps.filter(s=>!used.has(s.sid)).map(s=>option(s.sid,m.stepId,s.name)).join('')}</optgroup>`).join('')}
    </select></label>
    <label>Phone notification<select name="alert">
      ${option('off',alert,'Off · checklist only')+option('at',alert,'At the scheduled time')+option('early',alert,'Earlier')}
      ${winds.map(w=>`<option value="${w.id}" data-base="${w.link}" ${alert===w.id?'selected':''}>When ${esc(w.name)} starts</option>`).join('')}
    </select></label>
    <label id="earlyMinutes">Minutes before<input type="number" name="lead" value="${m.lead>0?m.lead:10}" min="1" max="720" required></label>
    <label id="actionLabel">Notification button<input name="quickLabel" maxlength="16" value="${esc(m.actionLabel||'')}" placeholder="Done"></label>
    <small id="labelHint">Use a short label you’re comfortable showing on your phone.</small>
    <p id="medPreview" aria-live="polite"></p>
    <button type="submit" class="wide green">Save</button>
    ${id?button('medDelete','Remove item','wide danger','',id):''}</form>`);
  medFields();
}
function readMed(f) {
  const m=copy(medById(f.dataset.id)||newMed());
  const fields=f.elements;
  m.name=fields.namedItem('name').value.trim();
  m.stepId=fields.stepId.value;
  m.actionLabel=fields.quickLabel.value.trim()||defaultAction(m);
  m.link=fields.link.value;
  m.days=ALL;m.once='';
  m.time=fields.time.valueAsNumber/60000;
  m.relation=fields.relation.value==='before'?'before':'after';
  m.gap=m.link&&fields.relation.value!=='at'?Number(fields.gap.value):0;
  const alert=fields.alert.value;
  m.wind=get(alert)?.kind==='routine'?alert:'';
  m.lead=alert==='off'?-1:alert==='early'?Number(fields.lead.value):0;
  return m;
}
function medFields() {
  const form=modal.querySelector('form'),fields=form.elements;
  const display=(id,visible)=>{
    const section=$('#'+id);
    section.hidden=!visible;
    section.querySelectorAll('input,select').forEach(input=>input.disabled=!visible);
  };
  const link=fields.link.value;
  display('fixedTime',!link);
  if(panel==='medFeed') return;
  display('relativeTime',!!link);
  display('offset',!!link && fields.relation.value!=='at');
  for(const opt of fields.alert.querySelectorAll('[data-base]')) {
    opt.hidden=opt.disabled=opt.dataset.base!==link||fields.relation.value!=='at';
    if(opt.hidden&&opt.selected) fields.alert.value='at';
  }
  display('earlyMinutes',fields.alert.value==='early');
  const m=readMed(form);
  display('actionLabel',m.lead>=0 && !m.wind);
  $('#labelHint').hidden=m.lead<0;
  $('#labelHint').textContent=m.wind?'This reminder opens the routine. Check off care in Meds or a linked step.':
    'Use a short label you’re comfortable showing on your phone.';
  compileMeds({items:state.items,meds:{items:[m],feed:copy(state.meds.feed)}});
  const displayItem=plan(state,today(),[m])[0]||m;
  $('#medPreview').textContent=Number.isFinite(displayItem.minute)?
    clock(displayItem.minute)+' · '+recurrence(m)+' · '+(m.lead<0?'No notification':'Notify at '+noticeTime(displayItem)):'Choose a time.';
}
function medReturn() {
  closeSheet();render();
  if(medOrigin==='medSettings') medSettings();
}
function medSubmit(form) {
  if(!form.elements.namedItem('name').value.trim()) return;
  if(panel==='medFeed') {
    const f=state.meds.feed;
    f.name=form.elements.namedItem('name').value.trim();
    f.link=form.elements.link.value;
    if(!f.link) {f.time=form.elements.time.valueAsNumber/60000;f.days=ALL;f.once='';}
  } else {
    const m=readMed(form),old=medById(m.id);
    if(old) Object.assign(old,m);else state.meds.items.push(m);
  }
  save();medReturn();
}
function medAction(action,id) {
  switch(action) {
    case 'medPast':return pastCare(id);
    case 'medForget': {
      const at=modal.querySelector('form').dataset.at;
      show('medForget','Remove this check-in?',`<p>Remove the record for ${esc(state.meds.checks[id]?.name)} on ${shortDate(id.split('@')[1])}?</p>`+
        button('medForgetConfirm','Remove check-in','wide danger','',id)+button('medPast','Cancel','wide soft','',id));
      modal.dataset.at=at;return;
    }
    case 'medForgetConfirm':return savePastCare(id,Number(modal.dataset.at),'');
    case 'medMove': {
      const entry=state.meds.checks[id];
      if(!misplaced(id,entry)) return;
      const day=id.split('@')[1],previous=shift(day,-1);
      return show('medMove','Move check to '+shortDate(previous)+'?',
        `<p>${esc(entry.name)} was checked at ${clock(entry.minute)} on ${shortDate(day)}. Keep that timestamp and leave the evening of ${shortDate(day)} unchecked.</p>`+
        button('medMoveConfirm','Move to '+shortDate(previous),'wide green','',id)+button('close','Cancel','wide soft'));
    }
    case 'medMoveConfirm':return moveCare(id);
    case 'medLog':return medLog();
    case 'medSettings':return medSettings();
    case 'medNew':case 'medEdit':case 'medFeed':
      medOrigin=panel;
      return action==='medFeed'?medFeed():medEdit(id);
    case 'medDelete':return show('medDelete','Remove item?',`<p>Remove ${esc(medById(id).name)} and its alert? Previous check-ins stay in your log.</p>`+
      button('medRemove','Remove item','wide danger','',id)+button('close','Cancel','wide soft'));
    case 'medRemove':
      state.meds.items=state.meds.items.filter(m=>m.id!==id);
      save();return medReturn();
  }
}
document.addEventListener('change',e=>{
  const key=e.target.dataset.med;
  if(!key) return;
  const [id,day]=key.split('@'),m=medById(id);
  if(!m || !careRows().some(row=>row.id===id && row.day===day)) return refreshPlan();
  const checks=state.meds.checks;
  const old=checks[key];
  if(e.target.checked) checks[key]=checkEntry(m,'app');
  else delete checks[key];
  if(!save(key)) {
    if(old) checks[key]=old;else delete checks[key];
  }
  render();
});
