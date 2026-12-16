'use strict';
const ALL = '0123456';
const names = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const localDay = date => new Date(date+'T12:00:00');
function shift(date,n) {
  const d = localDay(date);
  d.setDate(d.getDate()+n);
  return ymd(d);
}
const dayMinute = n => (n%1440+1440)%1440;
function clock(n) {
  const t = dayMinute(n);
  return (Math.floor(t/60)%12 || 12) + ':' + pad(t%60) + (t<720?' AM':' PM');
}
const inputTime = n => pad(Math.floor(dayMinute(n)/60))+':'+pad(dayMinute(n)%60);
// Project from real observations, keeping the user's starting values intact.
const averages=new Map();
function learned(step) {return averages.get(step.sid);}
function projectedSeconds(step) {
  const a=learned(step);
  return a ? a.seconds/a.count : Number(step.min)*60;
}
function minutesFor(steps) {
  if(!steps.length) return 0;
  return Math.max(1,Math.round(steps.reduce((sum,s)=>sum+projectedSeconds(s),0)/60));
}
const duration=item=>minutesFor(item.steps);
function showerStep(home) {
  return {sid:'home-shower',name:'Take a shower',min:home.shower,shower:true};
}
function buildAverages(data) {
  for(const item of [...data.items,...data.home.chores]) {
    for(const s of item.steps) if(!s.sid) s.sid=newItem('time').id;
  }
  averages.clear();
  for(const log of Object.values(data.log)) {
    for(const s of log.results) {
      if(!s.sid || s.skip || s.excluded || !(s.elapsed>0)) continue;
      const a=learned(s)||{seconds:0,count:0};
      a.seconds+=s.elapsed;
      a.count++;
      averages.set(s.sid,a);
    }
  }
}
const itemKey = (item,date) => item.id+'@'+date;
const copy = obj => JSON.parse(JSON.stringify(obj));
function recurrence(item) {
  if (item.once) return localDay(item.once).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  return ({'0123456':'Every day','12345':'Weekdays','06':'Weekends'})[item.days] ||
    [...item.days].map(d=>names[d]).join(', ');
}
function newItem(kind, name='', time=540, icon='flag') {
  return {id:Math.random().toString(36).slice(2)+Date.now().toString(36), kind, name, icon, time,
    days:ALL, once:'', lead:-1, link:'', relation:'after', gap:0,
    steps:kind==='routine'?[{name:'',min:5}]:[]};
}
function addOnDemandExample(data) {
  if(data.onDemandIntroduced) return;
  data.onDemandIntroduced=true;
  const name='Company coming over';
  if(data.items.some(i=>i.name.trim().toLowerCase()===name.toLowerCase())) return;
  data.items.push({...newItem('routine',name),onDemand:true,steps:[
    {name:'Clear the entryway and make room for coats',min:3},
    {name:'Put away clutter in the living room',min:5},
    {name:'Load dishes and wipe the counters',min:5},
    {name:'Wipe the bathroom sink and set out a fresh towel',min:4},
    {name:'Vacuum the main walkways',min:5},
    {name:'Set out drinks and snacks',min:3}
  ]});
}
function calculate(item, items) {
  if(item.onDemand) {
    item.link='';item.once='';item.lead=-1;
    delete item.minute;
    return item;
  }
  const base = items.find(i=>i.id===item.link);
  if (base) {
    item.days = base.days;
    item.once = base.once;
    item.minute = base.time + (item.relation==='after'?item.gap:-item.gap-duration(item));
  } else item.minute = item.time;
  return item;
}
function compile(state) {
  state.items.forEach(item=>calculate(item,state.items));
  if(state.meds) compileMeds(state);
  return state;
}
function addLunch(data) {
  if(data.lunchIntroduced) return;
  data.lunchIntroduced=true;
  if(!data.items.some(i=>i.name.trim().toLowerCase()==='lunch'))
    data.items.push(newItem('time','Lunch',720,'meal'));
}
const dinnerDefault=19*60;
function migrateDinner(data) {
  if(data.dinnerAtSeven) return;
  const dinner=data.items.find(i=>i.kind==='time' && i.name==='Dinner' && !i.once);
  if(dinner?.time===1110) dinner.time=dinnerDefault;
  data.dinnerAtSeven=true;
}
function initial() {
  const wake = {...newItem('time','Wake up',420,'sun'),wake:true};
  const dinner = newItem('time','Dinner',dinnerDefault,'meal');
  const bed = {...newItem('time','Bedtime',1350,'moon'),bedtime:true};
  const morning = {...newItem('routine','Morning routine'),link:wake.id,gap:5,
    steps:[{name:'Drink water',min:2},{name:'Stretch',min:5},{name:'Get ready',min:13},{name:'Make breakfast',min:10}]};
  const night = {...newItem('routine','Evening routine'),link:bed.id,relation:'before',
    steps:[{name:'Set out clothes',min:5},{name:'Brush teeth',min:3},{name:'Read',min:12}]};
  return compile({items:[wake,morning,dinner,night,bed],log:{},run:null});
}
const afternoonName='Afternoon routine';
function migrateRoutineNames(data) {
  if(data.routineNamesUpdated) return;
  const eveningIds=new Set();
  for(const i of data.items) {
    if(i.kind==='routine' && !i.onDemand && i.name==='Wind down') {
      i.name='Evening routine';
      eveningIds.add(i.id);
    }
  }
  for(const session of [...Object.values(data.log),data.run]) {
    if(!session) continue;
    const id=session.key.split('@')[0];
    if(id.startsWith('home-') && /^I[’']m home$/.test(session.name)) session.name=afternoonName;
    if(eveningIds.has(id) && session.name==='Wind down') session.name='Evening routine';
  }
  data.routineNamesUpdated=true;
}
let wakeInfo={};
function migrateWake(state) {
  if(!state.items.some(i=>i.wake)) {
    const i=state.items.find(i=>i.kind==='time'&&i.name.toLowerCase()==='wake up') ||
      state.items.find(i=>i.kind==='time'&&i.icon==='sun');
    if(i) i.wake=true;
  }
  // Older builds kept just one check-in on the recurring time itself.
  if(!state.wakeLog) state.wakeLog={};
  const wake=state.items.find(i=>i.wake);
  if(wake?.up) {
    const {day,minute,alarm}=wake.up;
    if(!state.wakeLog[day]) state.wakeLog[day]={minute,alarm:!!alarm};
    delete wake.up;
  }
}
function plannedWake(wake,day) {
  const time=wakeInfo.times?.[day];
  if(wake.sync && wakeInfo.id===wake.id && Number.isInteger(time)) return {time,source:'Phone alarm'};
  return {time:wake.time,source:wake.sync?'Fallback':''};
}
function identifyBedtime(data) {
  if(data.items.some(i=>i.bedtime)) return;
  const times=data.items.filter(i=>i.kind==='time' && !i.wake);
  const bed=times.find(i=>i.name.trim().toLowerCase()==='bedtime') ||
    times.find(i=>i.icon==='moon' && data.items.some(r=>r.link===i.id && r.relation==='before'));
  if(bed) bed.bedtime=true;
}
const scheduledOn=(i,day)=>i.once?i.once===day:i.days.includes(localDay(day).getDay());
const goalLength=minutes=>[Math.floor(minutes/60)?Math.floor(minutes/60)+'h':'',minutes%60?minutes%60+'m':''].filter(Boolean).join(' ');
const goalEnabled=bed=>bed?.followAlarm && bed.sleepGoal>0 && bed.sleepGoal<1440;
function goalAlarm(wake,night) {
  const morning=shift(night,1);
  if(!wake || wakeInfo.id!==wake.id || !scheduledOn(wake,morning)) return;
  const minute=wakeInfo.times?.[morning];
  if(!Number.isInteger(minute)) return;
  return {minute,at:+new Date(morning+'T'+inputTime(minute))};
}
// Keep every evening's routine, bedtime and care checks on the same plan
// even if a later alarm pushes them beyond midnight. Mirror Schedule.SleepGoal.
function goalEntry(i,bed,wake,night) {
  const alarm=goalAlarm(wake,night);
  let minute=i.minute+(bed.time<720?1440:0);
  let source='Usual bedtime';
  let at;
  if(alarm) {
    at=alarm.at+(i.minute-bed.time-bed.sleepGoal)*60000;
    const local=new Date(at);
    const offset=ymd(local)===night?0:ymd(local)<night?-1:1;
    minute=offset*1440+local.getHours()*60+local.getMinutes();
    source=goalLength(bed.sleepGoal)+' until '+clock(alarm.minute)+' alarm';
  }
  return {...i,minute,goalNight:true,source,goalAt:at};
}
const planOrder=i=>i.goalNight?i.minute:dayMinute(i.minute);
const nextDayLabel=i=>i.goalNight && i.minute>=1440?'Next day · ':'';
function wakeAt(state,wake,day) {
  const entry=state.wakeLog?.[day];
  if(entry) return {time:entry.minute,source:entry.alarm?'Alarm dismissed':'Logged'};
  if(wake.sync && wake.ignoreAlarmDay===day) return {time:wake.time,source:'Regular time'};
  return plannedWake(wake,day);
}
function plan(state,date,items=state.items) {
  const wake=state.items.find(i=>i.wake);
  const bed=state.items.find(i=>i.bedtime);
  const list=[];
  for(const i of items) {
    if(i.onDemand) continue;
    if(goalEnabled(bed) && (i.id===bed.id || i.link===bed.id)) {
      if(scheduledOn(i,date)) list.push(goalEntry(i,bed,wake,date));
      continue;
    }
    const linked=wake && (i===wake || i.link===wake.id);
    const baseDay=shift(date,-Math.floor(i.minute/1440));
    // An alarm shift can move the start of a linked routine across midnight.
    for(const offset of (linked?[0,-1,1]:[0])) {
      const ref=shift(baseDay,offset);
      if(i.once ? i.once!==ref : !i.days.includes(localDay(ref).getDay())) continue;
      const w=linked?wakeAt(state,wake,ref):null;
      const minute=i.minute+(linked?w.time-wake.time:0);
      if(shift(ref,Math.floor(minute/1440))!==date) continue;
      list.push(w?.source?{...i,minute,source:w.source}:i);
    }
  }
  return list.sort((a,b)=>planOrder(a)-planOrder(b) || a.steps.length-b.steps.length);
}
function migrateSession(run,now=Date.now()) {
  if(!run || run.startedAt!=null) return;
  const step=run.steps[run.index];
  const remaining=run.paused?run.left:run.until-now;
  step.spent=Math.max(0,(step.min+(run.extra||0))*60000-remaining);
  run.startedAt=now;
}
function begin(item,date,now=Date.now()) {
  // Keep the original id and start date readable, even for repeat runs in one day.
  const key=itemKey(item,date)+(item.onDemand?'@'+newItem('time').id:'');
  return {key,name:item.name,index:0,startedAt:now,paused:false,results:[],
    steps:copy(item.steps).map(s=>({...s,expected:Math.round(projectedSeconds(s)),spent:0}))};
}
function accountForTime(run,now=Date.now()) {
  const s=run.steps[run.index];
  s.spent=(s.spent||0)+(run.paused?0:Math.max(0,now-run.startedAt));
  run.startedAt=now;
}
function togglePause(run,now=Date.now()) {
  accountForTime(run,now);
  run.paused=!run.paused;
}
function activateStep(run,index,now=Date.now()) {
  if(index<=run.index||!run.steps[index]||run.steps[index].shower||run.paused) return;
  accountForTime(run,now);
  run.steps.splice(run.index,0,run.steps.splice(index,1)[0]);
}
function advance(run,skip,now=Date.now()) {
  accountForTime(run,now);
  const step=run.steps[run.index];
  const elapsed=Math.round(step.spent/1000);
  run.results.push({...step,skip,elapsed});
  run.index++;
  return run.index===run.steps.length;
}
