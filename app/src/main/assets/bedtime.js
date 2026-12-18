'use strict';

// Index nights by the morning they end on, including bedtimes after midnight.
// null is an intentional removal and prevents re-importing the same night.
const bedAccess=()=>native?.bedtimeAccess?native.bedtimeAccess():-1;
let bedAttempt='',retryAfter=0;
function bedtimeCutoff(day) {
  const wake=state.items.find(i=>i.wake),entry=state.wakeLog[day];
  const alarm=wake && wake.ignoreAlarmDay!==day && (wake.sync || state.items.some(goalEnabled)) &&
    goalAlarm(wake,shift(day,-1));
  if(!alarm && !entry) return;
  const useAlarm=alarm && (!entry || alarm.minute<=entry.minute);
  const minute=useAlarm?alarm.minute:entry.minute;
  return {at:+new Date(day+'T'+inputTime(minute)),minute,source:useAlarm?'alarm':'wake-up'};
}
function goalSettings(bed) {
  const minutes=bed.sleepGoal??480;
  return `<div class="syncBox goalBox">
    <label class="syncToggle">${icon('moon',18)}<span class="grow">Sleep goal</span>
      <input type="checkbox" role="switch" data-prop="followAlarm" ${bed.followAlarm?'checked':''}></label>
    ${bed.followAlarm?`<div class="pair">
      <label>Hours<input type="number" inputmode="numeric" data-prop="goalHours" min="0" max="23" required value="${Math.floor(minutes/60)}"></label>
      <label>Minutes<input type="number" inputmode="numeric" data-prop="goalMinutes" min="0" max="59" required value="${minutes%60}"></label>
    </div><p id="goalPreview" aria-live="polite"></p>
    <p>Your evening routine and bedtime reminders move with it. Without a matching alarm, your usual bedtime stays in place.</p>`:
    '<p>Set bedtime by counting back from the next morning’s phone alarm.</p>'}
  </div>`;
}
function previewGoal(bed) {
  if(!scheduledOn(bed,today())) return 'Bedtime isn’t scheduled for tonight.';
  const wake=state.items.find(i=>i.wake);
  if(!wake) return 'Add a wake-up time to match phone alarms.';
  const alarm=goalAlarm(wake,today());
  if(!alarm) return (wakeInfo.status?'No matching alarm for tomorrow. ':'Save to check tomorrow’s alarm. ')+
    'Usual bedtime · '+clock(bed.time);
  const entry=goalEntry({...bed,minute:bed.time},bed,wake,today());
  return 'Tonight · '+clock(entry.minute)+(entry.minute>=1440?' (next day)':'')+
    ' for '+goalLength(bed.sleepGoal)+' before the '+clock(alarm.minute)+' alarm.';
}
function captureBedtimes() {
  if(!state.autoBedFrom || !native?.lastScreenOff) return false;
  const now=Date.now(),days=[today(),shift(today(),-1)];
  // Recheck recent short estimates from the old last-screen-off rule. Leave
  // manual bedtimes, removals and longer nights alone.
  const pending=days.filter(d=>d>=state.autoBedFrom && (!(d in state.bedLog) ||
    (state.bedLog[d]?.estimated && (sleepMinutes(d)??Infinity)<90)))
    .map(day=>({day,cut:bedtimeCutoff(day)})).filter(r=>r.cut && r.cut.at<=now);
  if(!pending.length) return false;
  const attempt=JSON.stringify(pending);
  if(attempt===bedAttempt && now<retryAfter) return false;
  if(bedAccess()!==1) return false;
  bedAttempt=attempt;retryAfter=now+300000;
  const changed=new Map();
  for(const {day,cut} of pending) {
    const at=Number(native.lastScreenOff(cut.at));
    if(!Number.isFinite(at) || at<cut.at-16*3600000 || at>cut.at-90*60000) continue;
    changed.set(day,state.bedLog[day]);
    const date=new Date(at);
    state.bedLog[day]={day:ymd(date),minute:date.getHours()*60+date.getMinutes(),at,
      estimated:true,before:cut.minute,source:cut.source};
  }
  if(!changed.size) return false;
  if(save()) return true;
  for(const [day,old] of changed) {
    if(old) state.bedLog[day]=old;
    else delete state.bedLog[day];
  }
  return false;
}
let sleepMonday='';
const mondayOf=day=>shift(day,-((localDay(day).getDay()+6)%7));
const sleepText=minutes=>Math.floor(minutes/60)+'h '+minutes%60+'m';
function sleepMinutes(day) {
  const bed=state.bedLog[day],wake=state.wakeLog[day];
  if(!bed || !wake || day>today()) return null;
  // Older entries only have local wall times. Use calendar dates so a clock
  // change during the night doesn't silently add or lose an hour.
  const stamp=(date,entry)=>Math.floor((entry.at??+new Date(date+'T'+inputTime(entry.minute)))/60000);
  const end=stamp(day,wake),start=stamp(bed.day,bed);
  return end>start && end<=Math.floor(Date.now()/60000)?end-start:null;
}
function sleepWeek(monday) {
  const days=Array.from({length:7},(_,i)=>shift(monday,i));
  const values=days.map(sleepMinutes).filter(m=>m!==null);
  const count=values.length;
  return {days,count,average:count?Math.round(values.reduce((sum,m)=>sum+m,0)/count):null};
}
function sleepNight(day) {
  const bed=state.bedLog[day],wake=state.wakeLog[day],minutes=sleepMinutes(day);
  if(!bed && !wake) return '';
  const title=day>today()?'Tonight':names[localDay(day).getDay()]+', '+shortDate(day);
  const bedLabel=bed?.estimated?'Screen-off':'Bedtime';
  const wakeLabel=wake?.alarm?'Alarm dismissed':'Woke up';
  const timeButton=(action,symbol,label,entry,missing)=>button(action,
    `${icon(symbol,18)}<span class="grow"><small>${label}</small><b>${entry?clock(entry.minute):missing}</b></span>`,
    'nightTime '+(entry?'':'missing'),'',day);
  return `<section class="sleepNight" data-morning="${day}">
    <header><b>${title}</b>${minutes!==null?`<strong>${sleepText(minutes)}</strong>`:bed&&wake?'<small class="error">Check times</small>':''}</header>
    <div class="nightTimes">
      ${timeButton('bedEdit','moon',bedLabel,bed,'Add bedtime')}
      ${day<=today()?timeButton('wakeLog','sun',wakeLabel,wake,'Add wake-up'):''}
    </div>
  </section>`;
}
function bedtimeHistory() {
  const bed=state.items.find(i=>i.bedtime);
  const access=bedAccess(),on=!!state.autoBedFrom;
  const mode=!on?'Off':access===1?'On':'Needs Usage access';
  const current=mondayOf(today()),monday=sleepMonday||current;
  const {days,count,average}=sleepWeek(monday);
  const range=shortDate(monday)+' – '+shortDate(days[6])+', '+days[6].slice(0,4);
  const summary=count?count+' night'+(count===1?'':'s')+' logged':'Log both times to start';
  const nights=days.slice().reverse();
  if(current===monday && days[6]===today()) nights.unshift(shift(today(),1));
  const cut=bedtimeCutoff(today());
  const status=monday===current && on && access===1 && !(today() in state.bedLog)?
    !cut?'Waiting for a synced alarm or a wake-up check-in.':
    cut.at>Date.now()?'Will check after the '+clock(cut.minute)+' alarm.':
    'No clear stretch of rest before '+clock(cut.minute)+'. You can log bedtime manually.':'';
  return `<header class="sleepWeek">
    ${ib('sleepWeek','left','Previous sleep week',shift(monday,-7))}
    <b>${range}</b>
    <button class="ib" data-act="sleepWeek" data-id="${shift(monday,7)}" aria-label="Next sleep week" ${current===monday?'disabled':''}>${icon('right')}</button>
    </header>
    <section class="card art-sleep sleepAverage" aria-live="polite">${scene('sleep')}
      <b>Average sleep</b><strong>${count?sleepText(average):'—'}</strong><small>${summary}</small>
    </section>
    <p class="sleepNote">Estimated from bedtime to wake-up, grouped by the morning you woke up.</p>
    ${bed?button('edit',icon('moon',20)+`<span class="grow">Sleep goal<small>${goalEnabled(bed)?goalLength(bed.sleepGoal)+' · '+previewGoal(bed):'Adjust bedtime to your morning alarm'}</small></span>`+icon('right',17),'homeBanner sleepGoal','',bed.id):''}
    <div class="sleepTools">
      ${button('bedEdit',icon('plus',16)+'Log bedtime','soft')}
      ${button('bedSettings',icon('moon',17)+'Automatic bedtime log<small>'+mode+'</small>','link')}
    </div>
    ${status?'<p class="sleepNote">'+status+'</p>':''}
    ${nights.map(sleepNight).join('')}
    ${monday===current?'':button('sleepWeek','Back to this week','wide link')}`;
}
function bedSettings() {
  const access=bedAccess(),on=!!state.autoBedFrom;
  show('bedSettings','Automatic bedtime',`<p>Dayglow looks for at least 90 minutes of screen-off time in the 16 hours before your synced alarm or wake-up, whichever comes first.</p>
    <p>Brief phone checks of up to 10 minutes during the night can count as part of the same rest. Your phone can’t tell when you fell asleep. Tap a bedtime in Sleep history to correct it.</p>
    ${access<0?'<p>Automatic estimates need Android 9 or newer. You can log bedtime manually.</p>':
      `<div class="syncBox"><b>Usage access · ${access===1?'Allowed':'Off'}</b>
      <p>Android grants access to app usage history. Dayglow checks screen on and off times and keeps only the bedtime estimate and its wake-up reference on this phone.</p></div>
      ${on?'':button('bedEnable',access===1?'Turn on estimates':'Turn on and open Usage access','wide green')}
      ${on||access===1?button('bedAccess',access===1?'Manage Usage access':'Open Usage access','wide soft'):''}
      ${on?button('bedDisable','Turn off estimates','wide link'):''}
      ${access===0?'<p>Choose Dayglow in Android’s Usage access list and allow access. Then come back here.</p>':''}`}`);
}
function editBed(day) {
  const prior=state.bedLog[day];
  const recent=new Date().getHours()>=18?today():shift(today(),-1);
  const night=day?shift(day,-1):sleepMonday && sleepMonday<mondayOf(today())?shift(sleepMonday,5):recent;
  show('bedEdit',prior?'Edit bedtime':'Log bedtime',`<form data-day="${day}">
    <label>Night of<input name="night" type="date" min="1900-01-01" max="${today()}" value="${night}" ${prior?'readonly':''} required></label>
    <label>Went to bed at<input name="bedTime" type="time" value="${prior?inputTime(prior.minute):''}" required></label>
    ${prior?.estimated?`<small>Estimated from screen-off before your ${clock(prior.before)} ${prior.source}.</small>`:''}
    <p id="bedNote" aria-live="polite"></p>
    <button class="wide green" type="submit">Save bedtime</button>
    ${prior?button('bedRemove','Remove bedtime','wide danger','',day):''}</form>`);
  bedFields();
}
function bedFields() {
  const form=modal.querySelector('form'),f=form.elements;
  const night=f.night.value,minute=f.bedTime.valueAsNumber/60000;
  const day=night && shift(night,1),actual=minute<720?day:night;
  const at=new Date(actual+'T'+f.bedTime.value);
  const error=!night || !f.night.validity.valid || !Number.isFinite(minute)?'For a bedtime after midnight, choose the previous evening’s date.':
    at>Date.now() || at.getHours()*60+at.getMinutes()!==minute?'Choose a valid time in the past.':
    state.bedLog[day] && form.dataset.day!==day?'Already logged. Edit the existing bedtime in History.':'';
  $('#bedNote').textContent=error||'Bedtime · '+shortDate(actual)+' at '+clock(minute);
  form.querySelector('[type=submit]').disabled=!!error;
  if(!error) return {day,entry:{day:actual,minute,at:+at}};
}
function writeBed(day,entry) {
  const old=state.bedLog[day];
  state.bedLog[day]=entry;
  if(!save()) {
    if(old===undefined) delete state.bedLog[day];else state.bedLog[day]=old;
    return;
  }
  sleepMonday=day>=mondayOf(today())?'':mondayOf(day);
  closeSheet();render();
}
function bedAction(action,id) {
  if(action==='bedSettings') return bedSettings();
  if(action==='bedAccess') return native.usageSettings();
  if(action==='bedEdit') return editBed(id);
  if(action==='bedRemove') return show('bedRemove','Remove bedtime?',
    '<p>This night will stay blank unless you add it manually.</p>'+button('bedConfirm','Remove','wide danger','',id)+button('bedEdit','Cancel','wide soft','',id));
  if(action==='bedConfirm') return writeBed(id,null);
  const old=state.autoBedFrom;
  state.autoBedFrom=action==='bedEnable'?today():'';
  if(!save()) {state.autoBedFrom=old;return;}
  bedAttempt='';
  if(state.autoBedFrom && bedAccess()!==1) {bedSettings();native.usageSettings();}
  else {
    captureBedtimes();closeSheet();render();
    if(!state.autoBedFrom && bedAccess()===1) toast('Estimates off. Revoke Usage access in Settings anytime.');
  }
}
