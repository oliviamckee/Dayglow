'use strict';
const $ = s=>document.querySelector(s);
const main = $('#app'), modal=$('dialog'), nav=$('nav'), native=window.AndroidPlan;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const button=(act,label,cls='',title='',id='')=>`<button type="button" data-act="${act}" data-id="${esc(id)}" class="${cls}" ${title?'aria-label="'+esc(title)+'"':''}>${label}</button>`;
const ib=(act,ico,title,id='')=>button(act,icon(ico),'ib',title,id);
const get=id=>state.items.find(i=>i.id===id);
const stamp=date=>localDay(date).toLocaleDateString('en-US',{month:'long',day:'numeric'});
const shortDate=date=>localDay(date).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const detail=i=>i.steps.length+' step'+(i.steps.length===1?'':'s')+' · '+duration(i)+' min';
const leadText=n=>n<0?'Off':n===0?'At start':n+' min before';
let date=today(),lastDay=date,tab='Plan',panel='',draft,previousPanel,toastTimer,historyView='sessions';
function toast(msg) {
  $('#toast').textContent=msg;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200);
}
function load() {
  try {
    const raw=native?native.load():localStorage.getItem('daytrail1');
    return raw?JSON.parse(raw):initial();
  } catch { toast('Storage unavailable. Changes may be temporary.');return initial(); }
}
let state=load();
let mealLog=native?.meals?JSON.parse(native.meals()):(state.mealLog||{});
applyTheme();
migrateWake(state);
identifyBedtime(state);
migrateRoutineNames(state);
if(!state.bedLog) state.bedLog={};
migrateDinner(state);
addLunch(state);
addOnDemandExample(state);
if(!state.meds) state.meds=initialMeds(state);
if(!state.home) state.home=homeDefaults();
migrateHome(state.home);
// Drop the old arrival estimates without changing the daily bedtime.
delete state.home.bed;
delete state.home.dry;
migrateSession(state.run);
let lastNightView=lateNight();
function readWake() {
  wakeInfo=native?.wake ? JSON.parse(native.wake()) : {};
}
function onPlan(i) {
  return plan(state,date).find(entry=>entry.id===i.id) || i;
}
function save(changedCheck='') {
  buildAverages(state);
  connectMorning(state);
  const raw=JSON.stringify(compile(state));
  try {
    if (native) {
      if(!native.save(raw,changedCheck)) throw Error();
      readWake();
      readCareChecks();
    }
    else localStorage.setItem('daytrail1',raw);
    return true;
  } catch { toast('Could not save to this device.');return false; }
}
function show(name,heading,body) {
  panel=name;
  modal.innerHTML=`<div class="sheet"><header><h2>${esc(heading)}</h2>${ib('close','close','Close')}</header>${body}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop=0;
}
function closeSheet() {
  panel='';
  modal.close();
}
function goBack() {
  if (modal.open) { closeSheet();return true; }
  if(tab!=='Plan') { go('Plan'); return true; }
  if(date!==today()) { date=today();render();return true; }
  return false;
}
function go(next) {
  closeSheet();tab=next;render();window.scrollTo(0,0);
}
function chip(i) { return `<span class="chip ${i.icon}">${icon(i.icon,19)}</span>`; }
function scheduleText(i) {
  if(i.bedtime && goalEnabled(i)) {
    const current=plan(state,today(),[i])[0];
    return (current?nextDayLabel(current)+clock(current.minute):clock(i.time))+' · '+recurrence(i)+
      '<small>'+goalLength(i.sleepGoal)+' goal · Usual '+clock(i.time)+'</small>';
  }
  // Recurrence describes the plan. A single day's actual time belongs only on that day.
  if(i.wake && i.sync) {
    const next=new Date(wakeInfo.next);
    const matched=wakeInfo.id===i.id && wakeInfo.status==='matched' && +next>Date.now();
    if(matched) {
      const alarm=plannedWake(i,ymd(next));
      if(alarm.source==='Phone alarm')
        return clock(alarm.time)+' · '+recurrence(i)+'<small>Next alarm '+shortDate(ymd(next))+' · Fallback '+clock(i.time)+'</small>';
    }
    return clock(i.time)+' fallback · '+recurrence(i);
  }
  return clock(i.minute)+' · '+recurrence(i);
}
function itemRow(i,action='edit') {
  return button(action,`${i.kind==='time'?chip(i):'<span class="chip">'+icon('list')+'</span>'}
   <span class="grow"><b>${esc(i.name)}</b><small>${scheduleText(i)}</small></span>
   ${i.lead>=0?icon('bell',16):''}${icon('right',17)}`,'line','',i.id);
}
function week() {
  const monday=mondayOf(date);
  return `<div class="week">${Array.from({length:7},(_,k)=>{
    const day=shift(monday,k),d=localDay(day);
    return button('day',`<small>${names[d.getDay()]}</small><b>${d.getDate()}</b>`,
      (day===date?'selected ':'')+(day===today()?'today':''),d.toDateString(),day);
  }).join('')}</div>`;
}
const isMeal=i=>i?.kind==='time' && i.icon==='meal' && !i.wake && !i.bedtime;
function mealChanged() {
  if(native?.meals) mealLog=JSON.parse(native.meals());
  if(tab==='Plan'||tab==='Meds') render();
}
function mealButton(i,day) {
  const key=itemKey(i,day),minute=mealLog[key];
  if(minute!=null) return button('meal',icon('check',15)+clock(minute),'checkIn eaten',i.name+' logged at '+clock(minute),key);
  return day===today()?button('ate','I ate','checkIn','Mark '+i.name+' as eaten',key):'';
}
function mealSheet(key) {
  const [id,day]=key.split('@'),i=get(id),minute=mealLog[key];
  if(!isMeal(i)||day>today()||!scheduledOn(i,day)) return;
  const now=new Date(),current=now.getHours()*60+now.getMinutes();
  const time=minute??(day===today()?current:i.time);
  show('meal',i.name,`<p>${historyDate(day)} · Scheduled for ${clock(i.time)}</p>
    <form data-key="${esc(key)}" data-expected="${minute??-1}">
      <label>Time eaten<input name="eaten" type="time" required value="${inputTime(time)}" ${day===today()?'max="'+inputTime(current)+'"':''}></label>
      <button class="wide green" type="submit">${icon('check',17)}${minute==null?'Mark as eaten':'Save time'}</button>
    </form>
    ${minute!=null?button('undoMeal','Undo check-in','wide danger','',key):''}
    ${button('edit',icon('edit',15)+'Edit schedule','wide link','',id)}`);
}
function logMeal(key,minute,expected) {
  const [id,day]=key.split('@'),i=get(id);
  if(!isMeal(i)||day>today()||!scheduledOn(i,day)) return;
  if(native?.setMeal) {
    if(!native.setMeal(key,minute,expected)) {
      mealChanged();mealSheet(key);toast('Check the latest meal time and try again.');return;
    }
  } else {
    state.mealLog={...mealLog};
    if(minute<0) delete state.mealLog[key];else state.mealLog[key]=minute;
    if(!save()) {state.mealLog=mealLog;return}
    mealLog=state.mealLog;
  }
  closeSheet();mealChanged();
  toast(i.name+(minute<0?' check-in removed':' logged at '+clock(minute)));
}
function timeCard(i) {
  const key=itemKey(i,date), log=state.log[key], live=state.run?.key===key;
  const [t,ap]=clock(i.minute).split(' ');
  const time=`<time>${t}<small>${ap}</small></time>`;
  const dot=`<div class="rail"><i></i></div>`;
  const bell=i.lead>=0?icon('bell',14):'';
  if(i.kind==='time') {
    const canLog=i.wake && date<=today(),check=i.wake && date===today(),up=state.wakeLog[date];
    const meal=isMeal(i) && date<=today();
    const now=new Date();
    const savedAlarm=i.wake && i.source==='Phone alarm' && (date<today() ||
      (date===today() && i.minute<=now.getHours()*60+now.getMinutes()));
    const source=savedAlarm?'Saved alarm':i.source||'Planned';
    const hint=canLog?(up?(up.alarm?'Alarm dismissed':'Logged')+' · Edit':source+' · Log time'):i.source;
    const subtitle=hint?'<small>'+nextDayLabel(i)+hint+'</small>':'';
    const fromAlarm=up?.alarm;
    const badge=check && fromAlarm?
      '<div class="wakeActions">'+button('upNow','I’m up','checkIn','',i.id)+button('undoUp','Undo','link','Undo dismissal',i.id)+'</div>':
      check?button(up?'undoUp':'upNow',up?'Undo':'I’m up','checkIn','',i.id):'';
    return `<div class="slot marker">${time}${dot}<div class="markerContent">
    ${button(canLog?'wakeLog':meal?'meal':'edit',`${chip(i)}<span class="grow"><b>${esc(i.name)}</b>${subtitle}</span>${bell}${icon('right',16)}`,'timeRow','',canLog?date:meal?key:i.id)}${meal?mealButton(i,date):badge}</div></div>`;
  }
  const art=routineArt(i);
  const night=routineDay(i,date),prior=night!==date;
  const running=live || state.run?.key===itemKey(i,night);
  const action=running?'runner':log?'summary':canStart(i)?'start':'details';
  const label=running?'Resume':log?(log.done?'Done':'Review'):action==='start'?'Start':'View';
  return `<div class="slot task">${time}${dot}
    <article class="card art-${art}">${scene(art)}
    ${button('details',`<b>${esc(i.name)}</b><small>${prior?'Last night · '+shortDate(night):nextDayLabel(i)+detail(i)} ${bell}</small>`,'cardTitle','Open '+i.name,i.id)}
    ${button(action,icon(log?'check':action==='details'?'list':'play',14)+label,'pill','',log?key:i.id)}</article></div>`;
}
function planView() {
  const entries=plan(state,date);
  const previous=shift(today(),-1);
  const tonight=date===today() && lateNight() && plan(state,previous).find(i=>i.bedtime && i.goalNight && i.minute>=1440);
  return `<div class="top planTop"><div>
    <div class="date">${button('choose',icon('calendar',16)+stamp(date)+', '+date.slice(0,4)+icon('down',15))}</div>
    <h1 class="${date!==today()?'weekday':''}">${date===today()?'Today':localDay(date).toLocaleDateString('en-US',{weekday:'long'})}</h1></div>
    <div class="actions">${date!==today()?button('today','Today','soft'):button('appearance',icon('palette',23),'circle','Appearance')}${button('alerts',icon('bell',23),'circle'+(native && [...state.items,...state.meds.items].some(i=>i.lead>=0) && !native.allowed()?' blocked':''),'Reminders')}</div></div>
    ${week()}
    ${date===today() && native?.updateStatus?`<div id="updateNotice" aria-live="polite">${updateBanner()}</div>`:''}
    <div class="section"><h2>Daily plan</h2><div class="actions addHere">
      ${button('times',icon('sliders',17)+'Edit times','link')}${ib('add','plus','Add to daily plan')}</div></div>
    ${tonight?button('day',icon('moon',17)+'View last night’s plan · Bedtime '+clock(tonight.minute),'wide soft','',previous):''}
    ${state.run?button('runner',icon('play',15)+'Continue '+esc(state.run.name),'wide green'):''}
    <section class="timeline">${timeline(entries,date)}</section>`;
}
function libraryRow(i) {
  const home=!i;
  const name=home?afternoonName:i.name;
  const live=home?state.run?.home:state.run?.key.startsWith(i.id+'@');
  const id=i?.id||'';
  const demand=i?.onDemand;
  const art=scene(routineArt(i||state.home));
  const meta=home?homeLabel(state.home.after):demand?detail(i):
    i.link?describe(i):clock(i.minute)+' · '+recurrence(i);
  const open=home?(live?'runner':'arrive'):'details';
  const editAction=home?'afternoon':'edit';
  return `<div class="libraryRow">
    ${button(open,`<span class="routineArt">${art}</span>
      <span class="grow"><b>${esc(name)}</b><small>${esc(meta)}</small></span>`,'libraryTitle','',id)}
    ${demand||live?button(live?'runner':'start',icon('play',13)+(live?'Resume':'Start'),'quickStart','',id):''}
    ${ib(editAction,'edit','Edit '+name,id)}
    </div>`;
}
function routineMenu(category) {
  const choice=(action,symbol,name,hint,style)=>button(action,
    `<span class="chip ${style}">${icon(symbol,19)}</span><span class="grow"><b>${name}</b><small>${hint}</small></span>${icon('right',16)}`,'line');
  if(category==='daily') return show('add','Add to daily plan',
    choice('newTime','clock','Daily time','Mark a time like lunch or leaving for work.','sun')+
    choice('newRoutine','list','Scheduled routine','Plan a checklist for a set time or around a daily time.','')+
    choice('newDemand','play','On-demand routine','Save a checklist in Routines to start anytime.','moon'));
  if(category==='schedules') return show('routineMenu','Add a schedule',
    choice('newTime','clock','Daily time','Set a time for something like lunch or bedtime.','sun')+
    choice('cleanNew','calendar','Recurring clean','Set how often to clean and when it’s due.','moon'));
  show('routineMenu','Add to your plan',
    choice('newRoutine','clock','Scheduled routine','Put steps on your plan at a set time or around a meal or alarm.','sun')+
    choice('choreNew','home','Daily chore','Add an optional check to your afternoon routine.',''));
}
function library() {
  const routines=state.items.filter(i=>i.kind==='routine');
  // Bedtime just after midnight still belongs at the end of the routine list.
  const order=i=>get(i.link)?.bedtime && i.minute<720?i.minute+1440:dayMinute(i.minute);
  const scheduled=routines.filter(i=>!i.onDemand).sort((a,b)=>order(a)-order(b));
  const demand=routines.filter(i=>i.onDemand);
  const dinner=state.items.find(i=>i.kind==='time' && i.name.trim().toLowerCase()==='dinner');
  const pos=scheduled.findIndex(i=>order(i)>=(dinner?.minute??1020) || get(i.link)?.bedtime);
  scheduled.splice(pos<0?scheduled.length:pos,0,null);
  const section=(title,add,content)=>`<section class="librarySection">
    <header><h2>${title}</h2>${add}</header>
    <div class="libraryGroup">${content}</div></section>`;
  return `<div class="top"><h1>Routines</h1>${ib('alerts','bell','Reminders')}</div>`+
    section('On your plan',ib('routineMenu','plus','Add to your plan','plan'),scheduled.map(libraryRow).join(''))+
    section('On demand',ib('newDemand','plus','Add on-demand routine'),demand.map(libraryRow).join('')||
      '<p class="emptyLibrary">Use + to create a routine you can start anytime.</p>')+
    section('Schedules',ib('routineMenu','plus','Add a schedule','schedules'),
      button('times',icon('clock',21)+'<span class="grow"><b>Daily times</b><small>Wake up, meals & bedtime</small></span>'+icon('right',17),'scheduleLink')+
      cleaningLink());
}
function history() {
  const views=[['sessions','list','Sessions'],['averages','clock','Averages'],['wake','sun','Wake-ups'],['bed','moon','Sleep']];
  const heading=`<div class="top"><h1>History</h1>${button('medLog',icon('meds',18)+'Care log','link')}</div>
    <div class="historyTabs" role="group" aria-label="History views">${views.map(([id,symbol,name])=>
      `<button data-act="historyView" data-id="${id}" aria-pressed="${id===historyView}">${icon(symbol,19)}${name}</button>`).join('')}</div>`;
  if(historyView==='bed') return heading+bedtimeHistory();
  if(historyView==='wake') return heading+wakeHistory();
  if(historyView==='averages') return heading+averagesPanel();
  const days=new Map();
  for(const log of Object.values(state.log).sort((a,b)=>b.at-a.at)) {
    const day=log.key.split('@')[1];
    if(!days.has(day)) days.set(day,[]);
    days.get(day).push(log);
  }
  if(!days.size) return heading+emptyHistory('Your routine history','Finish a routine to see which steps you did and how long they took.');
  return heading+[...days.keys()].sort().reverse().map(day=>`<section class="sessionDay">
    <h3>${historyDate(day)}</h3><div class="libraryGroup">${days.get(day).map(sessionRow).join('')}</div></section>`).join('');
}
function historyDate(day) {
  const now=today();
  if(day===now) return 'Today · '+shortDate(day);
  if(day===shift(now,-1)) return 'Yesterday · '+shortDate(day);
  return localDay(day).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
}
function sessionRow(log) {
  const detail=log.manual?'Logged without timing':
    `${log.results.filter(s=>!s.skip).length} of ${log.results.length} steps · ${elapsed(log)}`;
  return button('summary',`<span class="chip${log.done?'':' sun'}">${icon(log.done?'check':'skip',18)}</span>
    <span class="grow"><b>${esc(homeResultName(log))}</b><small>${detail}</small></span>${icon('right',17)}`,'line','',log.key);
}
function emptyHistory(title,hint) {
  return `<section class="emptyHistory"><span class="chip">${icon('list')}</span>
    <h3>${title}</h3><p>${hint}</p>${button('today','View today’s plan'+icon('right',16),'soft')}</section>`;
}
function render() {
  if(tab==='Timer'&&!state.run) tab='Plan';
  nav.hidden=tab==='Timer';
  if (tab==='Timer') { $('#toast').classList.remove('show');drawChecklist();return; }
  nav.innerHTML=['Plan','Routines','Meds','History'].map((t,k)=>button('tab',icon(['calendar','list','meds','history'][k],23)+t,t===tab?'active':'','',t)).join('');
  nav.querySelector('.active')?.setAttribute('aria-current','page');
  main.innerHTML=tab==='Plan'?planView():tab==='Routines'?library():tab==='Meds'?medView():history();
}
function choose() {
  show('choose','Choose a day',`<label>Date<input id="pick" type="date" value="${date}" min="1900-01-01" max="9999-12-31"></label>
   <div class="actions">${button('weekBefore','Previous week','soft')}${button('weekAfter','Next week','soft')}</div>
   ${button('pick','Show day','wide green')}`);
}
function times() {
  const list=state.items.filter(i=>i.kind==='time').sort((a,b)=>a.time-b.time);
  show('times','Daily times',`<p>Tap a time to change it. Routines linked to that time will move with it.</p>
   ${list.map(i=>itemRow(i)).join('')}${button('newTime',icon('plus')+'Add a time','wide green')}`);
}
function wakeHistory() {
  const days=Object.keys(state.wakeLog).sort().reverse();
  return button('wakeLog',icon('plus',17)+'Log wake-up','wide soft','',today())+
    (days.map(day=>{
      const entry=state.wakeLog[day];
      return button('wakeLog',`<span class="chip sun">${icon('sun',18)}</span>
        <span class="grow"><b>${shortDate(day)}, ${day.slice(0,4)}</b>
        <small>${entry.alarm?'Alarm dismissed':'Logged wake-up'}</small></span>
        <b>${clock(entry.minute)}</b>${icon('edit',17)}`,'line','',day);
    }).join('')||'<p>Log when you woke up today or on an earlier day.</p>');
}
function wakeLog(day) {
  const wake=state.items.find(i=>i.wake);
  show('wakeLog','Log wake-up',`<form>
    <label>Date<input name="wakeDay" type="date" min="1900-01-01" max="${today()}" value="${day}" required></label>
    <label>Woke up at<input type="time" name="wakeTime" required></label>
    <p id="wakeNote" aria-live="polite"></p>
    <button class="wide green" type="submit">Save wake-up</button>
    ${button('clearWake','Remove this check-in','wide danger')}
    <div class="syncBox" id="wakeSource" hidden></div>
    </form>
    ${wake?button('edit',icon('clock',19)+`<span class="grow">Edit wake-up schedule<small>${scheduleText(wake)}</small></span>`+icon('right',17),'homeBanner','',wake.id):''}`);
  wakeFields(true);
}
function wakeFields(reset=false) {
  const form=modal.querySelector('form'),day=form.elements.wakeDay.value;
  const field=form.elements.wakeTime,old=state.wakeLog[day],now=new Date();
  if(reset) field.value=old?inputTime(old.minute):'';
  const validDay=form.elements.wakeDay.validity.valid && day<=today();
  const future=day===today() && field.valueAsNumber/60000>now.getHours()*60+now.getMinutes();
  const prefix=old?(old.alarm?'Alarm dismissed at ':'Currently logged at ')+clock(old.minute)+'. ':'';
  const wake=state.items.find(i=>i.wake);
  const alarm=wake && plannedWake(wake,day);
  const source=$('#wakeSource');
  source.hidden=day!==today()||!!old||!!field.value||alarm?.source!=='Phone alarm';
  if(!source.hidden) {
    const regular=wake.ignoreAlarmDay===day;
    const explanation=regular?`You’re using your regular time of ${clock(wake.time)} today.`:
      `Today’s plan uses the ${clock(alarm.time)} alarm Dayglow saved from your phone.`;
    const action=regular?'Restore '+clock(alarm.time)+' alarm time':'Use '+clock(wake.time)+' for today';
    source.innerHTML=`<b>No wake-up logged</b><p>${explanation}</p>`+
      (alarm.time===wake.time?'':button('toggleWakeAlarm',action,'wide soft'));
  }
  $('#wakeNote').textContent=!validDay?'Choose today or an earlier date.':future?'Choose a time that has already passed.':
    prefix+'Only '+shortDate(day)+' will change. Your regular schedule stays the same.';
  form.querySelector('[data-act=clearWake]').hidden=!validDay||!old;
  form.querySelector('button[type=submit]').disabled=!validDay||future||!field.validity.valid;
  return validDay&&!future&&field.validity.valid;
}
function storeWake(day,entry) {
  const old=state.wakeLog[day];
  if(entry && entry.at==null) entry.at=+new Date(day+'T'+inputTime(entry.minute));
  if(entry) state.wakeLog[day]=entry;else delete state.wakeLog[day];
  if(save()) {captureBedtimes();return true;}
  if(old) state.wakeLog[day]=old;else delete state.wakeLog[day];
  return false;
}
function finishWake(day,entry,toggle=false) {
  if(!day||day>today()) return;
  const wake=state.items.find(i=>i.wake);
  const alarm=wake && plannedWake(wake,day);
  const canChange=day===today() && alarm?.source==='Phone alarm' && alarm.time!==wake.time;
  const old=state.wakeLog[day];
  if(toggle && (!canChange||old)) return;
  const prior=wake?.ignoreAlarmDay;
  // Undoing a check-in at the very same minute as the cached alarm would
  // otherwise leave the rejected time on the plan with no visible change.
  const matchingUndo=canChange && !entry && old?.minute===alarm.time;
  if(toggle || matchingUndo) wake.ignoreAlarmDay=toggle && prior===day?'':day;
  if(!storeWake(day,entry)) {
    if(wake) wake.ignoreAlarmDay=prior;
    return;
  }
  if(tab==='Plan') date=day;
  if(tab==='History' && historyView==='bed') sleepMonday=day>=mondayOf(today())?'':mondayOf(day);
  closeSheet();render();
  if(toggle || matchingUndo) return toast('Today’s plan · '+clock(wakeAt(state,wake,day).time));
  toast(entry?'Wake-up · '+shortDate(day)+' · '+clock(entry.minute):'Check-in removed for '+shortDate(day));
}
function alerts() {
  const list=state.items.filter(i=>i.lead>=0);
  let status='<p>This preview saves your choices. Reminders are delivered by the Android app.</p>';
  if (native) {
    status=native.allowed()?button('test',icon('bell',17)+'Send test notification','soft'):
      '<p>Allow notifications so your phone can show reminders.</p>'+button('enable','Allow notifications','wide green');
    status+=button('settings','Notification settings','link');
    if (!native.precise()) status+='<p>Android may delay reminders. Allow precise alarms for closer timing.</p>'+button('precise','Open alarm access','soft');
  }
  show('alerts','Reminders',`<h3>Daily plan</h3>
   ${list.map(i=>button('notifyEdit',`<span class="grow"><b>${esc(i.name)}</b><small>${clock(onPlan(i).minute)} · ${leadText(i.lead)}</small></span>${icon('edit',18)}`,'line','',i.id)).join('')||'<p>No alerts for daily times or routines. Manage medication alerts separately below.</p>'}
   ${button('selectAlert',icon('plus',17)+'Choose an item','wide green')}
   ${button('medTab',icon('meds',17)+'Meds & care alerts'+icon('right',16),'wide soft')}
   <h3>Phone notifications</h3>${status}
   <p>Reminders stay until you check them off, swipe them away or reach 4 AM. Opening a reminder keeps it visible.</p>
   <p>To open Dayglow when you dismiss your alarm, use Samsung Modes and Routines.</p>`);
}

function notificationEdit(id) {
  const i=get(id);
  show('notifyEdit',i.name,`<p>Send a phone notification for this item at ${clock(onPlan(i).minute)} or a little earlier.</p>
    <label>Notify me<select id="notificationLead">${[-1,0,5,10,15,30,60].map(v=>option(v,i.lead,leadText(v))).join('')}</select></label>
    ${button('notifySave','Save notification','wide green','',id)}`);
}
function describe(i) {
  if (!i.link) return recurrence(i);
  const when=i.relation==='after'?(i.gap?i.gap+' min after ':'Starts at '):(i.gap?'Ends '+i.gap+' min before ':'Ends at ');
  const name=get(i.link).name;
  const anchor=name==='Wake up'?'wake-up':/^(Lunch|Dinner|Bedtime)$/.test(name)?name.toLowerCase():name;
  return when+anchor+' · '+recurrence(i);
}
function isEveningRoutine(i) {
  return i?.kind==='routine' && !i.onDemand &&
    (get(i.link)?.bedtime || /^(evening routine|wind down)$/i.test(i.name.trim()));
}
// A phone-alarm dismissal is provisional until the user confirms waking up.
// This boundary is independent of the notification and care-list reset.
function lastNightOpen(i) {
  const wake=state.wakeLog[today()];
  return (!wake || wake.alarm) && isEveningRoutine(i);
}
function routineDay(i,selected) {
  if(selected!==today() || !lastNightOpen(i) || state.log[itemKey(i,selected)] ||
      state.run?.key===itemKey(i,selected)) return selected;
  const prior=shift(selected,-1);
  if(state.log[itemKey(i,prior)] || !plan(state,prior).some(r=>r.id===i.id)) return selected;
  return prior;
}
function canStart(i,day=date) {
  return day===today() || (lastNightOpen(i) && day===shift(today(),-1));
}
function details(id) {
  const selected=tab==='Routines'?today():date;
  const day=routineDay(get(id),selected);
  const i=plan(state,day).find(entry=>entry.id===id)||get(id),key=itemKey(i,day);
  const lastNight=day===shift(today(),-1) && lastNightOpen(i);
  const tonight=selected===today() && lastNightOpen(i) && !state.log[itemKey(i,today())] &&
    plan(state,today()).some(r=>r.id===id);
  const live=i.onDemand?state.run?.key.startsWith(id+'@'):state.run?.key===key;
  const info=i.onDemand?'On demand · '+detail(i):
    `${clock(i.minute)} – ${clock(i.minute+duration(i))} · ${duration(i)} min<br>${esc(describe(i))}`;
  show('details',i.name,`${lastNight?`<div class="sub">${icon('moon',17)}Last night · ${shortDate(day)}</div>`:''}<p>${info}</p>
    ${i.lead>=0?'<div class="sub">'+icon('bell',16)+' Notification · '+leadText(i.lead)+'</div>':''}
    ${i.steps.map((s,k)=>`<div class="line"><small>${k+1}</small><b class="grow">${esc(s.name)}</b><small>${minutesFor([s])} min</small></div>`).join('')}
    ${button('edit',icon('edit',17)+'Edit routine','wide soft','',id)}
    ${live?button('runner','Continue','wide green'):!i.onDemand&&state.log[key]?button('summary','View result','wide green','',key):
      i.onDemand||(canStart(i,day)&&plan(state,day).some(entry=>entry.id===id))?
        button(tonight&&!lastNight?'startTonight':'start',icon('play',16)+(lastNight?'Start for last night':tonight?'Start for tonight':'Start routine'),'wide green','',id):''}
    ${tonight && lastNight && !live?button('startTonight','Start for tonight instead','wide link','',id):''}`);
}
function edit(i) {
  previousPanel=panel;
  draft=copy(i);
  if (!i.afterChores && !i.onDemand && !get(i.id) && date!==today() && tab==='Plan') draft.once=date;
  editor();
}
function option(v,selected,label) {
  return `<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(label)}</option>`;
}
function numberInput(prop,value,max=240,min=1) {
  return `<input type="number" inputmode="numeric" min="${min}" max="${max}" data-prop="${prop}" value="${value}" aria-label="Minutes" required>`;
}
function alarmStatus(i) {
  if(!native) return 'Phone alarms are available in the Android app. This preview uses the fallback time.';
  if(wakeInfo.id!==i.id||!wakeInfo.status||i.from!==get(i.id)?.from||i.to!==get(i.id)?.to||i.days!==get(i.id)?.days||i.once!==get(i.id)?.once)
    return 'Save to check the next alarm. Other days use your fallback time.';
  const d=new Date(wakeInfo.next);
  const when=shortDate(ymd(d))+' at '+clock(d.getHours()*60+d.getMinutes());
  return ({matched:'Following '+when+'. Other days use your fallback time.',
    outside:'The next alarm is '+when+', outside your window. Using the fallback time.',
    day:'The next alarm is '+when+', on an unselected day.',
    fixed:'Keeping the first alarm for today. Tap I’m up to adjust it.'})[wakeInfo.status] ||
    'No upcoming alarm shared by Android. Using your fallback time.';
}
function wakeSettings(i) {
  return `<div class="syncBox">
    <label class="syncToggle">${icon('clock',18)}<span class="grow">Use next alarm time</span>
    <input type="checkbox" data-prop="sync" role="switch" ${i.sync?'checked':''}></label>
    ${i.sync?`<div class="pair">
      <label>Earliest alarm<input required type="time" data-prop="from" value="${inputTime(i.from??240)}"></label>
      <label>Latest alarm<input required type="time" data-prop="to" value="${inputTime(i.to??719)}"></label>
    </div><p id="alarmStatus">${esc(alarmStatus(i))}</p>`:'<p>Use the next alarm Android shares on your selected days.</p>'}
    </div>
    <details class="wakeGuide"><summary>Open Dayglow when I dismiss an alarm</summary>
      <p>On your Galaxy, go to Settings → Modes and Routines → Routines → +.</p>
      <p><b>If</b> · Selected alarm dismissed → choose your Samsung Clock alarm.</p>
      <p><b>Then</b> · Apps → Open an app or do an app action → Dayglow. Choose Open Dayglow, or Alarm dismissed to also shift today’s plan.</p>
      <p>Save and test with a temporary alarm. Your phone may need to be unlocked. Sync only reads the alarm time. No reminder is needed.</p>
    </details>`;
}
const careSets=[
  {name:'Shower',icon:'drops',steps:[['Take a shower',15],['Dry hair',10],['Apply deodorant',1],['Get dressed',5]]},
  {name:'Skincare',icon:'sparkles',steps:[['Wash face',2],['Apply serum',1],['Moisturize',2],['Apply sunscreen',2]]},
  {name:'Daily basics',icon:'heart',steps:[['Floss',2],['Brush teeth',3],['Brush hair',2]]}
];
let stepScroll=0;
function stepEditor(i) {
  const move=i.steps.find(s=>s.fromRoutine);
  return `<div class="stepHeading"><h3>Steps</h3>${button('personalCare',icon('sparkles',17)+'Personal care','carePicker')}</div>
    ${stepHint(i.steps)}<div class="steps">${i.steps.map((s,k)=>`<div class="step">
    ${stepHandle(i.steps,k)}
    <input aria-label="Step ${k+1}" data-prop="step-${k}" placeholder="Step ${k+1}" value="${esc(s.name)}" maxlength="64" required>
    ${numberInput('min-'+k,s.min)}<small>min</small>
    ${i.afterChores||i.steps.length>1?ib('remove','close','Remove step',k):''}</div>`).join('')}</div>
    ${button('step',icon('plus',17)+'Add step','link')}
    ${move?`<p>Saving moves the shower from ${esc(move.fromRoutine==='home'?afternoonName:get(move.fromRoutine).name)}.</p>`:
      i.steps.some(isShower)?'<p>To move your shower, open Personal care in the routine you want it in.</p>':''}`;
}
function showerSources() {
  return [{id:'home',name:afternoonName,steps:state.home.after},...state.items.filter(i=>i.kind==='routine')]
    .filter(i=>i.id!==(draft.afterChores?'home':draft.id) && (i.id==='home'||i.steps.length>1))
    .map(i=>({...i,step:i.steps.find(isShower)}))
    .filter(i=>i.step?.sid && !state.meds.items.some(m=>m.stepId===i.step.sid));
}
function personalCare() {
  stepScroll=modal.scrollTop;
  const sources=showerSources();
  show('personalCare','Personal care',`<form>
    <p>Pick steps for ${esc(draft.name.trim()||'your routine')}. You can change the order and minutes before saving.</p>
    ${careSets.map((set,k)=>`<section class="careSet">
      <header>${icon(set.icon,19)}<h3 class="grow">${set.name}</h3>${button('careSet','Select all','link','Select all · '+set.name,k)}</header>
      ${set.steps.map(([name,min],j)=>{
        const exists=draft.steps.some(s=>s.name.trim().toLowerCase()===name.toLowerCase()||(!k&&!j&&isShower(s)));
        return `<label class="choice"><input type="checkbox" name="pick" value="${k}-${j}" ${exists?'disabled checked':''}>
          <span class="grow">${name}</span><small>${exists?'Added':min+' min'}</small></label>
          ${k===0 && j===0 && !exists && sources.length?`<div id="showerChoice" hidden><label>Already in ${sources.map(i=>esc(i.name)).join(', ')}<select name="source">
            ${sources.map(i=>option(i.id,'','Move from '+i.name)).join('')}${option('','','Add another shower')}</select></label></div>`:''}`;
      }).join('')}</section>`).join('')}
    <div class="saveBar">${button('backToSteps',icon('left',16)+'Back','link')}<button class="green" type="submit" disabled>Add steps</button></div></form>`);
  updatePersonalCare();
}
function updatePersonalCare() {
  const choices=modal.querySelectorAll('[name=pick]:checked:enabled');
  const choice=$('#showerChoice');
  if(choice) choice.hidden=!modal.querySelector('[value="0-0"]').checked;
  modal.querySelectorAll('.careSet').forEach((group,k)=>{
    const toggle=group.querySelector('button');
    const label=group.querySelector('input:enabled:not(:checked)')?'Select all':'Clear';
    toggle.textContent=label;
    toggle.setAttribute('aria-label',label+' · '+careSets[k].name);
    toggle.disabled=!group.querySelector('input:enabled');
  });
  const add=modal.querySelector('[type=submit]');
  add.disabled=!choices.length;
  add.textContent=choices.length?'Add '+choices.length+' step'+(choices.length===1?'':'s'):'Add steps';
}
function toggleCareSet(k) {
  const group=modal.querySelectorAll('.careSet')[k],on=!!group.querySelector('input:enabled:not(:checked)');
  group.querySelectorAll('input:enabled').forEach(c=>c.checked=on);
  updatePersonalCare();
}
function backToSteps() {
  editor();modal.scrollTop=stepScroll;
}
function addPersonalCare(form) {
  const checked=[...form.querySelectorAll('[name=pick]:checked:enabled')];
  if(!checked.length) return;
  const groups=new Set();
  const steps=checked.map(input=>{
    const [k,j]=input.value.split('-').map(Number);
    groups.add(k);
    const [name,min]=careSets[k].steps[j];
    const source=!k&&!j && showerSources().find(i=>i.id===form.elements.source?.value);
    return source?{...source.step,fromRoutine:source.id}:{name,min};
  });
  if(!draft.name.trim() && !get(draft.id)) draft.name=groups.size===1?careSets[[...groups][0]].name:'Personal care';
  if(draft.steps.length===1&&!draft.steps[0].name.trim()&&!draft.steps[0].sid) draft.steps=[];
  draft.steps.push(...steps);
  backToSteps();
  modal.querySelector('.steps .step:last-child')?.scrollIntoView({block:'center'});
}
// Moving is deferred until Save, so cancelling or removing the inserted step leaves the source alone.
function applyCareMoves(item) {
  const moves=item.steps.filter(s=>s.fromRoutine);
  if(!moves.length) return true;
  const s=moves[0],source=showerSources().find(i=>i.id===s.fromRoutine && i.step.sid===s.sid);
  if(moves.length!==1 || !source || !isShower(s)) {
    feedback('Remove the moved shower and add a new step instead.');return false;
  }
  if(source.id==='home'?state.run?.home:state.run?.key.startsWith(source.id+'@')) {
    feedback('Finish the other routine before moving its shower.');return false;
  }
  source.steps.splice(source.steps.indexOf(source.step),1);
  delete s.fromRoutine;
  return true;
}
function editor() {
  const i=draft, routine=i.kind==='routine',exists=get(i.id);
  if(i.afterChores) {
    show('edit','After chores',`<form><p>These steps follow the chores you choose. You can also do them on their own. Leave this list empty for chores only.</p>
      ${stepEditor(i)}
      <div class="saveBar"><small id="estimate"></small><button class="green" type="submit">Save</button></div></form>`);
    return estimate();
  }
  const choices=state.items.filter(a=>a.kind==='time');
  const schedule=i.onDemand?'onDemand':i.link;
  const todayOrSelected=date<today()?today():date;
  const dayPicker=`<div class="days">${[1,2,3,4,5,6,0].map(day=>button('toggleDay',names[day].slice(0,2),i.days.includes(day)?'selected':'',names[day],day)).join('')}</div>`;
  const fields=i.link?`
    <div class="pair"><label>Timing<select data-prop="relation">${option('after',i.relation,'Start after')}${option('before',i.relation,'Finish before')}</select></label>
    <label>Gap in minutes${numberInput('gap',i.gap,720,0)}</label></div>
    <p>Follows the same days as ${esc(get(i.link).name)}. Set the gap to 0 to start or finish right at that time.</p>`:
    `<div class="pair"><label>${i.bedtime?'Usual bedtime':i.sync?'Fallback time':'Time'}<input type="time" data-prop="time" value="${inputTime(i.time)}" required></label>
     <label>Repeat<select data-prop="repeat">${option('repeat',i.once?'once':'repeat','Weekly')}${option('once',i.once?'once':'repeat','Once')}</select></label></div>
     ${i.once?`<label>Date<input type="date" min="1900-01-01" max="9999-12-31" data-prop="once" value="${i.once||todayOrSelected}" required></label>`:dayPicker}`;
  const steps=routine?stepEditor(i):'';
  const title=i.wake?'Wake-up schedule':i.bedtime?'Bedtime schedule':(exists?'Edit ':'New ')+(routine?'routine':'daily time');
  show('edit',title,`<form>
    <label>Name<input data-prop="name" value="${esc(i.name)}" maxlength="48" placeholder="${routine?'After work':'Leave for work'}" required></label>
    ${routine?artPicker(i):''}
    ${routine?`<label>Schedule<select data-prop="link">${option('',schedule,'Fixed time')}${option('onDemand',schedule,'On demand')}${choices.map(a=>option(a.id,schedule,'Link to '+a.name)).join('')}</select></label>`:
      `<div class="days">${['sun','meal','moon','home','work','heart','flag'].map(v=>button('symbol',icon(v,18),v===i.icon?'selected':'',v,v)).join('')}</div>`}
    ${i.wake?wakeSettings(i):''}
    ${i.bedtime?goalSettings(i):''}
    ${i.onDemand?'<p>Start from Routines whenever you like. No scheduled time or reminders.</p>':fields}
    ${steps}
    <div class="saveBar"><small id="estimate"></small><button class="green" type="submit">Save</button></div>
    ${exists?button('delete',icon('trash',17)+'Delete '+(routine?'routine':'time'),'wide danger'):''}
    </form>`);
  estimate();
}
function estimate() {
  if(draft.afterChores) {
    $('#estimate').textContent=draft.steps.length?'Estimated · '+duration(draft)+' min':'Chores only';
    return;
  }
  if(draft.onDemand) {
    $('#estimate').textContent='On demand · '+duration(draft)+' min';
    return;
  }
  if(draft.bedtime && draft.followAlarm) {
    const valid=goalEnabled(draft);
    $('#goalPreview').textContent=valid?previewGoal(draft):'Enter a sleep goal of at least one minute.';
    $('#estimate').textContent=valid?'Sleep goal · '+goalLength(draft.sleepGoal):'Set a sleep goal';
    return;
  }
  const base=calculate(copy(draft),state.items);
  const item=plan(state,today(),[base]).find(i=>i.goalNight)||base;
  const day=Math.floor(item.minute/1440);
  const note=day===0?'':day<0?' · previous day':' · next day';
  $('#estimate').textContent=clock(item.minute)+note+(item.steps.length?' · '+duration(item)+' min':'');
}
function redrawEditor(focus) {
  const top=modal.scrollTop;
  editor();modal.scrollTop=top;
  if(focus) modal.querySelector('[data-prop="'+focus+'"]')?.focus();
}

modal.addEventListener('input',e=>{
  const input=e.target,prop=input.dataset.prop,v=input.value;
  if(panel==='sessionDate') return sessionDateFields();
  if(panel==='personalCare') return updatePersonalCare();
  if(input.id==='autoUpdates') return native.setAutoUpdates(input.checked);
  if(panel==='wakeLog') return wakeFields(input.name==='wakeDay');
  if(panel==='medPast') return pastCareFields(input.name!=='whichDay');
  if(panel==='bedEdit') return bedFields();
  if(panel==='medEdit'||panel==='medFeed') return medFields();
  if(!prop) return homeInput(input);
  if(prop==='repeat') draft.once=v==='once'?(date<today()?today():date):'';
  else if(prop==='link') {
    draft.onDemand=v==='onDemand';
    draft.link=draft.onDemand?'':v;
  }
  else if(prop==='sync') draft.sync=input.checked;
  else if(prop==='followAlarm') {
    draft.followAlarm=input.checked;
    draft.sleepGoal??=480;
  }
  else if(prop==='goalHours'||prop==='goalMinutes') {
    const hours=$('[data-prop=goalHours]'),minutes=$('[data-prop=goalMinutes]');
    draft.sleepGoal=hours.validity.valid && minutes.validity.valid?hours.valueAsNumber*60+minutes.valueAsNumber:0;
  }
  else if(['time','from','to'].includes(prop)) {
    if(v) draft[prop]=Number(v.slice(0,2))*60+Number(v.slice(3,5));
    if($('#alarmStatus')) $('#alarmStatus').textContent=alarmStatus(draft);
  }
  else if(prop.startsWith('step-')) draft.steps[prop.slice(5)].name=v;
  else if(prop.startsWith('min-')) draft.steps[prop.slice(4)].min=v===''?'':Number(v);
  else if(prop==='gap'||prop==='lead') draft[prop]=v===''?'':Number(v);
  else draft[prop]=v;
  if(prop==='name' && draft.kind==='routine' && !draft.art) modal.querySelector('.artPicker').outerHTML=artPicker(draft);
  if(prop==='repeat'||prop==='link'||prop==='sync'||prop==='followAlarm') redrawEditor();
  else estimate();
});
function feedback(msg) {
  const el=modal.querySelector('#estimate');
  el.textContent=msg;el.classList.add('error');el.scrollIntoView({block:'nearest'});
}
modal.addEventListener('submit',e=>{
  e.preventDefault();
  if(panel==='sessionDate') return moveSession();
  if(panel==='personalCare') return addPersonalCare(e.target);
  if(panel==='meal') {
    const f=e.target;
    return logMeal(f.dataset.key,f.elements.eaten.valueAsNumber/60000,Number(f.dataset.expected));
  }
  if(panel==='bedEdit') {
    const result=bedFields();
    if(result) writeBed(result.day,result.entry);
    return;
  }
  if(panel==='medPast') {
    const result=pastCareFields();
    if(result) savePastCare(e.target.dataset.key,Number(e.target.dataset.at),result.to,result.entry);
    return;
  }
  if(panel==='wakeLog') {
    const f=e.target.elements;
    if(wakeFields()) finishWake(f.wakeDay.value,{minute:f.wakeTime.valueAsNumber/60000});
    return;
  }
  if(panel==='medEdit'||panel==='medFeed') return medSubmit(e.target);
  if(panel==='choreEdit'||panel==='arrivalSettings'||panel==='pastClean') return homeSubmit(e);
  const i=draft;
  i.name=i.name.trim();
  i.steps.forEach(s=>s.name=s.name.trim());
  if (!i.name||i.steps.some(s=>!s.name)) return feedback('Enter a name for each item.');
  if(!i.afterChores&&!i.onDemand&&!i.link&&!i.days&&!i.once) return feedback('Choose at least one day.');
  if(i.bedtime && i.followAlarm && !goalEnabled(i)) return feedback('Enter a sleep goal of at least one minute.');
  if(duration(i)>1439) return feedback('Keep routines under 24 hours.');
  if (i.afterChores?state.run?.home:state.run?.key.startsWith(i.id+'@')) return feedback('Finish the checklist before editing.');
  if(!applyCareMoves(i)) return;
  if(i.afterChores) {
    state.home.after=i.steps;
    save();render();
    return previousPanel==='arrive'?arrival():showAfternoon();
  }
  calculate(i,state.items);
  const old=get(i.id);
  const checkAlarm=i.sync && (!old?.sync || old?.from!==i.from || old?.to!==i.to);
  if(i.kind==='time'&&i.icon==='sun'&&!state.items.some(a=>a.wake)) i.wake=true;
  if(i.kind==='time'&&!i.wake && (i.icon==='moon'||i.name.toLowerCase()==='bedtime') && !state.items.some(a=>a.bedtime)) i.bedtime=true;
  if(old) {
    // A step repurposed for another task must not silently record medication.
    for(const m of state.meds.items) {
      const prior=m.stepId && old.steps.find(s=>s.sid===m.stepId);
      if(prior && (i.onDemand || !i.steps.some(s=>s.sid===prior.sid && s.name===prior.name)))
        delete m.stepId;
    }
    Object.assign(old,i);
  }
  else state.items.push(i);
  save();
  if(!old && tab==='Plan' && i.once) date=shift(i.once,Math.floor(i.minute/1440));
  if(i.onDemand && tab!=='Routines') go('Routines');
  else {closeSheet();render();}
  if(previousPanel==='times') times();
  if(checkAlarm) {
    show('wakeSaved','Alarm sync',`<p>${esc(alarmStatus(i))}</p>
      <p>Tap <b>I’m up</b> on your plan to shift today’s linked routines to when you get up.</p>${button('close','Got it','wide green')}`);
  }
  else if(!modal.open) toast(i.onDemand?'Saved to On demand':goalEnabled(i)?previewGoal(i):'Saved · '+clock(onPlan(i).minute));
});
function deletePrompt() {
  const linked=[...state.items,...state.meds.items,state.meds.feed].some(i=>i.link===draft.id);
  if(state.run?.key.startsWith(draft.id+'@')) return feedback('Finish the checklist before deleting.');
  show('delete','Delete '+get(draft.id).name+'?',`<p>This removes it from ${get(draft.id).onDemand?'Routines':'your schedule'}. ${linked?'Linked routines and care items will keep their current times as fixed times.':''} History will stay.</p>
  ${button('deleteNow','Delete','wide danger')}${button('cancelDelete','Keep it','wide soft')}`);
}
function deleteNow() {
  state.items=state.items.filter(i=>i.id!==draft.id);
  if(state.meds.feed.link===draft.id) state.meds.feed.link='';
  [...state.items,...state.meds.items].filter(i=>i.link===draft.id).forEach(i=>{
    const delta=Math.floor(i.minute/1440);
    if (i.once) i.once=shift(i.once,delta);
    i.days=[...i.days].map(d=>(Number(d)+delta+7)%7).sort().join('');
    i.time=dayMinute(i.minute);i.link='';
  });
  save();closeSheet();render();
}

function timeText(seconds) {
  const minutes=Math.floor(seconds/60),rest=seconds%60;
  return [minutes&&minutes+' min',(rest||!minutes)&&rest+' sec'].filter(Boolean).join(' ');
}
const elapsed=l=>timeText(l.results.reduce((t,s)=>t+s.elapsed,0));

function drawChecklist() {
  const r=state.run;
  const [routineId,day]=r.key.split('@');
  const done=r.results.filter(s=>!s.skip).length;
  let previous='';
  const rows=r.steps.map((s,i)=>{
    const current=i===r.index, result=r.results[i], group=s.group||'';
    const heading=group!==previous && group && group!==s.name && group!==r.name?'<h3>'+esc(group)+'</h3>':'';
    previous=group;
    const title=esc(s.name);
    if(result) return heading+`<div class="checkRow past">${icon(result.skip?'skip':'check',20)}
      <span class="grow">${title}</span>${result.skip?'<small>Skipped</small>':''}</div>`;
    const care=stepCare(r,s);
    const status=care?.entry?'Already checked at '+clock(care.entry.minute):
      care?.key?'Checks off in Meds · '+esc(care.m.name):care?'Routine only · Check the date in Meds':'';
    if(current) return heading+`<button type="button" class="checkRow current" data-act="done" ${care?'':'aria-label="Mark '+title+' done"'} ${r.paused?'disabled':''}>
      ${care?.entry?icon('check',20):'<span class="tickBox"></span>'}<span class="grow"><small>${r.paused?'Paused':care?.entry?status:'Now'}</small>
      <b>${care?.entry?'Continue':title}</b>${care?'<small>'+(care.entry?esc(care.m.name):status)+'</small>':''}</span></button>`;
    return heading+`<div class="checkRow later"><span class="nextDot"></span><span class="grow">${title}${care?.entry?'<small>'+status+'</small>':''}</span>
      ${r.paused?'':button('activate','Do now','link','Work on '+s.name,i)}</div>`;
  }).join('');
  main.innerHTML=`<section class="checklist">
    <header>${ib('home','down','Return to plan')}<b>${done} of ${r.steps.length} done</b>${button('stop','End','link')}</header>
    <h1>${esc(r.name)}</h1>
    ${day===shift(today(),-1) && isEveningRoutine(get(routineId))?
      `<div class="sub">${icon('moon',17)}Last night · ${shortDate(day)}</div>`:''}
    <p>${r.paused?'Tracking paused. Resume when you’re ready.':'Check off the highlighted step when you finish. Dayglow keeps time quietly.'}</p>
    ${extraCleans(r).length?button('chooseClean',icon('plus',16)+'Add a clean','link addClean'):''}
    ${rows}
    <div class="quietControls">${button('pause',icon(r.paused?'play':'pause',16)+(r.paused?'Resume':'Pause'),'soft')}
    ${r.paused?'':button('skip',icon('skip',16)+'Skip step','link')}</div>
  </section>`;
  const active=$('.current');
  if(active.getBoundingClientRect().bottom>innerHeight-100||active.getBoundingClientRect().top<0)
    active.scrollIntoView({block:'center'});
}
function averageLine(s) {
  const a=learned(s);
  if(!a) return '<small>Starting estimate · '+s.min+' min</small>';
  return '<small>Average '+timeText(Math.round(a.seconds/a.count))+' · '+a.count+(a.count===1?' recording':' recordings')+'</small>';
}
function averagesPanel() {
  const groups=[...state.items.filter(i=>i.kind==='routine'),...state.home.chores,
    {name:'After chores',steps:state.home.after}].filter(i=>i.steps.some(learned));
  if(!groups.length) return emptyHistory('Step averages','As you check off steps, Dayglow learns how long they usually take. Finish a routine to see your first averages.');
  return `<h3>Step averages</h3><p>Tap a routine to see how each step contributes to your next estimate.</p>
    ${groups.map(i=>`<details class="averageGroup"><summary>
      <span class="grow"><b>${esc(i.name)}</b><small>${i.steps.length===1?'1 step timed':i.steps.filter(learned).length+' of '+i.steps.length+' steps timed'}</small></span>
      <strong>${duration(i)} min</strong>${icon('down',18)}</summary>
      ${i.steps.map(s=>`<div class="line"><span class="grow">${esc(s.name)}${averageLine(s)}</span></div>`).join('')}</details>`).join('')}
    <p class="sleepNote">Each recording counts equally. Pauses, skipped steps and excluded times don’t count. Untimed steps use your starting estimate.</p>`;
}
function editableSession(key) {
  const log=state.log[key];
  return log && !log.manual && !key.startsWith('home-') && !key.startsWith('clean-') &&
    !log.results.some(s=>s.chore || s.nextDue);
}
function editSessionDate(key) {
  if(!editableSession(key)) return;
  const log=state.log[key],day=key.split('@')[1],now=today();
  show('sessionDate','Change date',`<form data-key="${esc(key)}">
    <h3>${esc(log.name)}</h3>
    <p>Currently on ${historyDate(day)}. Choose the day this routine belongs to.</p>
    <label>Routine date<input name="sessionDay" type="date" min="1900-01-01" max="${now}" value="${day}" required></label>
    ${day===now?button('sessionYesterday',icon('moon',17)+'Yesterday · '+shortDate(shift(now,-1)),'wide soft'):''}
    <p id="sessionNote" aria-live="polite"></p>
    <small>Step times and averages stay the same. Medication and sleep logs are separate.</small>
    <button class="green wide" type="submit">Save date</button>
    ${button('summary','Cancel','wide link','',key)}
  </form>`);
  sessionDateFields();
}
function sessionDateFields() {
  const form=modal.querySelector('form'),field=form.elements.sessionDay;
  const from=form.dataset.key,parts=from.split('@'),day=field.value;
  parts[1]=day;
  const to=parts.join('@');
  const error=!editableSession(from)?'This session is no longer available.':
    !field.validity.valid || !day || day>today()?'Choose today or an earlier date.':
    from===to?'':state.log[to]?'This routine is already logged for that day. Choose another date.':
    state.run?.key===to?'A session is in progress for that day. Choose another date.':'';
  const note=$('#sessionNote'),submit=form.querySelector('[type=submit]');
  note.classList.toggle('error',!!error);
  note.textContent=error || (from===to?'':'Move this session to '+historyDate(day)+'?');
  submit.disabled=!!error || from===to;
  if(!submit.disabled) return {from,to,day};
}
function moveSession() {
  const move=sessionDateFields();
  if(!move) return;
  const {from,to,day}=move,log=state.log[from];
  delete state.log[from];
  state.log[to]={...log,key:to};
  if(!save()) {
    delete state.log[to];state.log[from]=log;
    $('#sessionNote').textContent='Couldn’t save the new date. Your original session is unchanged.';
    return;
  }
  closeSheet();render();toast('Routine moved to '+historyDate(day));
}
function summary(key) {
  const l=state.log[key];
  if(l.manual) {
    show('summary',l.name,`<p>Logged on ${shortDate(l.key.split('@')[1])} without timing. The next due date was set to ${shortDate(l.nextDue)}.</p>`+button('close','Done','wide green'));
    return;
  }
  const dates=l.results.filter(s=>s.nextDue).map(s=>`<p>${esc(s.group)} · Next due ${shortDate(s.nextDue)}</p>`).join('');
  const steps=l.results.map((s,k)=>{
    const timed=s.sid&&!s.skip&&s.elapsed>0;
    return `<div class="line result">${icon(s.skip?'skip':'check',17)}
      <div class="grow">${esc(s.name)}${timed?`<small>${s.excluded?'Excluded':'Planned '+timeText(s.expected)} · ${button('sample',s.excluded?'Include':'Exclude','textButton',(s.excluded?'Include ':'Exclude ')+s.name+' in averages',k)}</small>` :''}</div>
      <small>${s.skip?'Skipped':timeText(s.elapsed)}</small></div>`;
  }).join('');
  const onlyShower=showerOnly(l);
  const noChores=key.startsWith('home-') && !l.results.some(s=>s.chore);
  const canRestart=key.startsWith('home-') && key.endsWith('@'+today()) && !state.run;
  const title=onlyShower?(l.done?'Shower logged':'Shower skipped'):l.done?'Routine complete':'Routine review';
  show('summary',title,`<h3>${esc(homeResultName(l))} · ${elapsed(l)}</h3>
    ${editableSession(key)?button('sessionDate',icon('calendar',17)+'<span class="grow">'+historyDate(key.split('@')[1])+'</span><b>Change date</b>','line sessionDate','',key):''}
    ${noChores && l.done?'<p>Afternoon routine complete. No chores selected.</p>':''}
    ${dates}${steps}
    ${l.results.some(s=>s.sid&&!s.skip&&s.elapsed>0)?'<p class="sleepNote">Exclude an unusual time to keep it out of future estimates. It stays in your history.</p>':''}
    ${button('close','Done','wide green')}
    ${canRestart?button('reopenHome',icon('play',15)+'Start again','wide link','',key):''}`);
  modal.dataset.log=key;
}
function finishStep(skip) {
  const r=state.run;
  const step=r.steps[r.index];
  if(!skip) readCareChecks();
  const care=!skip && stepCare(r,step);
  const key=care?.key && !care.entry?care.key:'';
  const previous=key?copy(r):null;
  if(key) state.meds.checks[key]=checkEntry(care.m,'routine');
  const finished=advance(r,skip);
  recordChoreStep(r);
  if(finished) {
    const log={key:r.key,name:r.name,results:r.results,at:Date.now(),done:r.results.every(s=>!s.skip)};
    state.log[r.key]=log;state.run=null;
  }
  if(!save(key) && key) {
    if(finished) delete state.log[r.key];
    state.run=previous;
    delete state.meds.checks[key];readCareChecks();
    render();toast('Could not save this step. Check Meds before continuing.');
    return;
  }
  if(finished) {go('Plan');summary(r.key);}
  else render();
}
function refreshPlan() {
  if(native?.meals) mealLog=JSON.parse(native.meals());
  readWake();
  readCareChecks();
  captureBedtimes();
  if(panel==='bedSettings') {
    if(state.autoBedFrom && bedAccess()===1) closeSheet();
    else bedSettings();
  }
  lastNightView=lateNight();
  if(panel==='edit' && $('#alarmStatus')) $('#alarmStatus').textContent=alarmStatus(draft);
  if(panel==='edit' && $('#goalPreview')) estimate();
  if(lastDay!==today()) {
    if(date===lastDay) date=today();
    lastDay=today();
    if(panel==='arrive') arrival();
    if(panel==='cleaning') showCleaning();
  }
  render();if(panel==='alerts') alerts();
  if(panel==='medSettings') medSettings();
  if(panel==='medLog') medLog();
  if(panel==='times') times();
  if(panel==='wakeLog') wakeFields();
}
// Only the dedicated app shortcut invokes this. Android does not tell us
// the time of the original gesture, so record when the shortcut reached us.
function alarmDismissed(timestamp) {
  const at=new Date(timestamp),day=ymd(at);
  if(day!==today()) return;
  const wake=state.items.find(i=>i.wake);
  if(wake?.sync && wake.ignoreAlarmDay===day) return;
  const scheduled=wake && plan(state,day).some(i=>i.id===wake.id);
  const alreadySet=!!state.wakeLog[day];
  const linkedRunning=state.run && get(state.run.key.split('@')[0])?.link===wake?.id;
  if(scheduled && !alreadySet && !linkedRunning) {
    if(!storeWake(day,{minute:at.getHours()*60+at.getMinutes(),alarm:true,at:timestamp})) return;
  }
  if(tab!=='Timer' && !modal.open) {
    date=day;
    go('Plan');
  } else refreshPlan();
  if(!scheduled) toast('No wake-up scheduled today');
  else if(!alreadySet && !linkedRunning) toast('Today’s wake-up moved to '+clock(state.wakeLog[day].minute));
}
function openReminder(key) {
  const [id,day]=key.split('@');
  if(medById(id)) {
    go('Meds');
    if(!careRows().some(m=>m.id===id && m.day===day)) {medLog();return;}
    const row=document.getElementById('row-'+id);
    if(row) {row.scrollIntoView({block:'center'});row.closest('section').classList.add('careFocus');}
    return;
  }
  if (!get(id)||!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  date=day;go('Plan');
  const item=get(id);
  if(item.kind==='routine') details(id);
  else if(isMeal(item) && day<=today() && scheduledOn(item,day)) mealSheet(key);
  else {
    const row=Array.from(main.querySelectorAll('.timeRow')).find(b=>b.dataset.id===(item.wake?day:id));
    if(row) row.scrollIntoView({block:'center'});
  }
}
function dispatch(action,id) {
  const r=state.run,k=Number(id);
  if(action.startsWith('bed')) return bedAction(action,id);
  if(action==='medTab') {go('Meds');medSettings();return;}
  if(action.startsWith('med')) return medAction(action,id);
  switch(action) {
    case 'close': closeSheet();break;
    case 'appearance':showAppearance();break;
    case 'updates':showUpdates();break;
    case 'checkUpdates':native.checkUpdates();break;
    case 'installUpdate':showUpdates();native.installUpdate(id);break;
    case 'releaseNotes':native.openRelease();break;
    case 'dismissUpdate':native.dismissUpdate(id);updateStatusChanged();break;
    case 'acknowledgeUpdate':native.acknowledgeUpdate();updateStatusChanged();break;
    case 'mode':case 'palette':case 'collection':setTheme(action,id);break;
    case 'art':pickArt(id);break;
    case 'meal':mealSheet(id);break;
    case 'ate': {
      const now=new Date();
      if(id.endsWith('@'+today())) logMeal(id,now.getHours()*60+now.getMinutes(),-1);
      else refreshPlan();
      break;
    }
    case 'undoMeal':logMeal(id,-1,Number(modal.querySelector('form').dataset.expected));break;
    case 'home': go('Plan');break;
    case 'tab': if(id==='Plan'&&tab==='Plan') date=today();go(id);break;
    case 'today': date=today();go('Plan');break;
    case 'wakeLog':return wakeLog(id);
    case 'clearWake':return finishWake(modal.querySelector('[name=wakeDay]').value,null);
    case 'toggleWakeAlarm':return finishWake(modal.querySelector('[name=wakeDay]').value,null,true);
    case 'upNow':case 'undoUp': {
      const wake=get(id),now=new Date();
      if(!wake?.wake||date!==ymd(now)) break;
      return finishWake(date,action==='upNow'?{minute:now.getHours()*60+now.getMinutes(),at:+now}:null);
    }
    case 'day': date=id;render();break;
    case 'choose': choose();break;
    case 'pick': if($('#pick').value&&$('#pick').reportValidity()) { date=$('#pick').value;go('Plan'); }break;
    case 'weekBefore':case 'weekAfter': date=shift(date,action==='weekAfter'?7:-7);go('Plan');break;
    case 'times': times();break;
    case 'add': routineMenu('daily');break;
    case 'routineMenu': routineMenu(id);break;
    case 'newTime': edit(newItem('time'));break;
    case 'newRoutine': edit(newItem('routine'));break;
    case 'newDemand': edit({...newItem('routine'),onDemand:true});break;
    case 'edit': edit(get(id));break;
    case 'details': details(id);break;
    case 'toggleDay':
      draft.days=draft.days.includes(id)?draft.days.replace(id,''):[...draft.days,id].sort().join('');
      redrawEditor();break;
    case 'symbol': draft.icon=id;redrawEditor();break;
    case 'step': draft.steps.push({name:'',min:5});redrawEditor('step-'+(draft.steps.length-1));break;
    case 'personalCare':personalCare();break;
    case 'backToSteps':backToSteps();break;
    case 'careSet':toggleCareSet(k);break;
    case 'reorder':stepOptions(k);break;
    case 'up':case 'down':moveStep(k,k+(action==='up'?-1:1),true);break;
    case 'remove': draft.steps.splice(k,1);redrawEditor();break;
    case 'delete': deletePrompt();break;
    case 'cancelDelete': editor();break;
    case 'deleteNow':deleteNow();break;
    case 'alerts':alerts();break;
    case 'notifyEdit': notificationEdit(id);break;
    case 'notifySave': {
      const item=get(id);item.lead=Number($('#notificationLead').value);
      save();render();alerts();
      if(native && item.lead>=0 && !native.allowed()) native.permission(false);
      break;
    }
    case 'selectAlert':show('selectAlert','Choose an item',state.items.filter(i=>!i.onDemand).map(i=>itemRow(i,'notifyEdit')).join('')+button('add','Add an item','wide soft'));break;
    case 'settings':case 'enable':native.permission(action==='settings');break;
    case 'precise':native.timing();break;
    case 'test':native.test();break;
    case 'startTonight':case 'start': {
      if (r) { show('active','Routine in progress',`<p>Finish or end ${esc(r.name)} before starting another routine.</p>`+button('runner','Continue','wide green'));break; }
      const item=get(id),selected=item.onDemand||tab==='Routines'?today():date;
      const day=action==='startTonight'?today():routineDay(item,selected);
      if(!item.onDemand) {
        const key=itemKey(item,day);
        if(state.log[key]) return summary(key);
        if(!canStart(item,day)||!plan(state,day).some(i=>i.id===id)) return details(id);
        if(action==='start' && day===today() && lastNightOpen(item) && state.log[itemKey(item,shift(day,-1))])
          return details(id);
      }
      state.run=begin(item,day);save();go('Timer');break;
    }
    case 'runner': go('Timer');break;
    case 'pause':togglePause(r);save();render();break;
    case 'activate':activateStep(r,k);save();render();break;
    case 'historyView':historyView=id;if(id==='bed') {sleepMonday='';captureBedtimes();}render();break;
    case 'sleepWeek':
      sleepMonday=id && id<mondayOf(today())?id:'';
      render();window.scrollTo(0,0);break;
    case 'sample': {
      const key=modal.dataset.log;
      const step=state.log[key].results[k];
      step.excluded=!step.excluded;save();render();summary(key);break;
    }
    case 'done':case 'skip':finishStep(action==='skip');break;
    case 'stop':show('stop','End this routine?', '<p>This attempt won’t be saved to history.'+(r.steps.some(s=>s.chore)?' Completed chores will still count.':'')+'</p>'+button('end','End routine','wide danger')+button('close','Keep going','wide soft'));break;
    case 'end':state.run=null;save();go('Plan');break;
    case 'summary':summary(id);break;
    case 'sessionDate':editSessionDate(id);break;
    case 'sessionYesterday':
      modal.querySelector('[name=sessionDay]').value=shift(today(),-1);
      sessionDateFields();break;
    default:homeAction(action,id);
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b) dispatch(b.dataset.act,b.dataset.id);
  else if(e.target===modal) closeSheet();
});
modal.addEventListener('cancel',()=>{panel='';});
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refreshPlan();});
setInterval(()=>{
  if(lastDay!==today() || lastNightView!==lateNight()) refreshPlan();
  else if(!document.hidden && captureBedtimes() && tab==='History') render();
},15000);
save();captureBedtimes();render();
