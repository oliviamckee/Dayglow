const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(3000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.requests=[];
      window.recordedMeals={};
      window.night=true;
      window.updateState={installed:'0.9.0',automatic:true,checked:Date.now()};
      window.AndroidPlan={
        updateStatus:()=>JSON.stringify(updateState),
        setAutoUpdates:value=>updateState.automatic=value,
        checkUpdates:()=>{updateState.checking=true;updateStatusChanged()},
        openRelease:()=>window.notesOpened=true,
        installUpdate:version=>{window.requested=version;updateState.phase='downloading';updateStatusChanged()},
        dismissUpdate:version=>updateState.dismissed=version,
        acknowledgeUpdate:()=>updateState.justUpdated=false,
        nightMode:()=>window.night,
        windowColors:(bg,dark)=>window.colors=[bg,dark],
        meals:()=>JSON.stringify(recordedMeals),
        setMeal:(key,time,expected)=>{
          if((recordedMeals[key]??-1)!==expected) return false;
          if(time<0) delete recordedMeals[key];else recordedMeals[key]=time;
          return true;
        },
        save:(raw,key)=>{window.raw=raw;window.changedKey=key;return true},load:()=>window.raw||'',
        checks:()=>JSON.stringify(JSON.parse(window.raw).meds.checks),
        wake:()=>{
          const w=JSON.parse(raw).items.find(i=>i.wake);
          if(!w?.sync) return '{}';
          const tm=window.mockTime??420;
          const alarm=new Date();alarm.setHours(0,tm,0,0);
          if(window.nextDay) alarm.setDate(alarm.getDate()+1),alarm.setHours(8,0,0,0);
          return JSON.stringify({id:w.id,status:'matched',next:alarm.getTime(),
            times:{[today()]:tm,[shift(today(),1)]:480}});
        },
        allowed:()=>false,precise:()=>false,awake:()=>{},
        permission:settings=>requests.push(settings),timing:()=>requests.push('exact')
      };
    });
    await page.route('**/*',async route=>{
      const filename=new URL(route.request().url()).pathname.slice(1);
      if(!['index.html','app.js','reorder.js','art.js','themes.js','scenes.webp','city.webp','forest.webp','haven.webp','model.js','home.js','meds.js','bedtime.js','style.css','jakarta.woff2'].includes(filename))
        return route.abort();
      return route.fulfill({path:path.resolve('build/packed/assets',filename)});
    });
    await page.clock.setFixedTime(new Date('2026-12-15T06:25:00'));
    await page.goto('https://appassets.androidplatform.net/index.html');
    assert.deepEqual(await page.evaluate(()=>window.colors),['#151229',true]);
    const action=id=>page.locator('[data-act="'+id+'"]').first().click();
    assert.equal(await page.locator('.updateBanner').count(),0);
    await action('appearance');
    await action('updates');
    assert(await page.getByText('You’re up to date').isVisible());
    await page.getByRole('switch',{name:'Check automatically'}).uncheck();
    assert.equal(await page.evaluate(()=>updateState.automatic),false);
    await action('checkUpdates');
    assert(await page.locator('[data-act=checkUpdates]').isDisabled());
    await page.evaluate(()=>{Object.assign(updateState,{failed:true,checking:false});updateStatusChanged()});
    await page.getByRole('button',{name:'Try again'}).click();
    const update=props=>page.evaluate(props=>{Object.assign(updateState,props);updateStatusChanged()},props);
    await update({failed:false,checking:false,installed:'0.11.0',available:'0.11.1',downloadable:true});
    await page.screenshot({path:'outputs/AppUpdates.png'});
    await action('releaseNotes');
    assert(await page.evaluate(()=>window.notesOpened));
    await page.locator('dialog').getByRole('button',{name:'Update',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.requested),'0.11.1');
    await update({progress:65});
    assert.equal(await page.getByRole('progressbar').getAttribute('value'),'65');
    assert.equal(await page.locator('[data-act=installUpdate]').count(),0);
    await page.screenshot({path:'outputs/AppUpdating.png'});
    for(const phase of ['verifying','preparing','settings','confirm']) {
      await update({phase});
      assert.equal(await page.locator('[data-act=installUpdate],[data-act=checkUpdates]').count(),0);
    }
    for(const phase of ['permission','blocked','invalid','failed','storage','installFailed','ready']) {
      await update({phase});
      assert(await page.locator('dialog [data-act=installUpdate]').isEnabled());
    }
    assert(await page.locator('dialog').getByRole('button',{name:'Install',exact:true}).isVisible());
    await action('close');
    await update({phase:'',permission:true});
    await page.setViewportSize({width:320,height:740});
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.screenshot({path:'outputs/UpdateBanner.png'});
    await page.locator('.quickUpdate').click();
    assert(await page.getByRole('progressbar').isVisible());
    await page.setViewportSize({width:375,height:812});
    await update({phase:'ready'});
    await action('close');
    await page.locator('.updateBanner [data-act=updates]').click();
    await action('close');
    await action('dismissUpdate');
    assert.equal(await page.locator('.updateBanner').count(),0);
    await update({available:'0.12.0',downloadable:false,phase:''});
    await page.locator('.updateBanner [data-act=updates]').click();
    assert.equal(await page.locator('[data-act=installUpdate]').count(),0);
    await page.evaluate(()=>{updateState.available='';updateStatusChanged();closeSheet()});
    await update({installed:'0.11.1',justUpdated:true,failed:true});
    assert(await page.getByText('Updated to Dayglow 0.11.1').isVisible());
    assert.equal(await page.locator('[data-act=installUpdate]').count(),0);
    await page.screenshot({path:'outputs/Updated.png'});
    await page.locator('.updateBanner [data-act=updates]').click();
    assert(await page.getByText('Dayglow 0.11.1 is installed').isVisible());
    await action('close');
    await action('acknowledgeUpdate');
    await update({failed:false});
    assert.equal(await page.locator('.updateBanner').count(),0);
    await page.evaluate(async()=>{
      for(const file of ['scenes','city','forest','haven']){
        const img=new Image();img.src=file+'.webp';await img.decode();
      }
      window.night=false;applyTheme();
      window.lunch=itemKey(state.items.find(i=>i.name==='Lunch'),today());
      openReminder(lunch);
    });
    assert.deepEqual(await page.evaluate(()=>window.colors),['#f8f6ff',false]);
    await page.getByRole('button',{name:'Mark as eaten',exact:true}).click();
    assert.equal(await page.evaluate(()=>recordedMeals[lunch]),385);
    await page.getByRole('button',{name:/Lunch logged/}).click();
    await page.getByRole('button',{name:'Undo check-in'}).click();
    await page.evaluate(()=>{recordedMeals[lunch]=380;mealChanged()});
    assert(await page.getByRole('button',{name:'Lunch logged at 6:20 AM'}).isVisible());
    assert.equal(await page.evaluate(()=>JSON.parse(raw).meds.items.length),0);
    await page.evaluate(require('./care-fixture'));
    assert.equal(await page.evaluate(()=>JSON.parse(raw).meds.items.filter(m=>m.lead>=0).length),5);
    await page.evaluate(()=>openReminder(itemKey(state.meds.items[1],today())));
    assert(await page.getByText('Allow phone notifications').isVisible());
    assert.equal(await page.locator('.careFocus input').count(),2);
    await page.evaluate(()=>{
      const saved=JSON.parse(raw),m=saved.meds.items[1];
      saved.meds.checks[itemKey(m,today())]={name:m.name,at:Date.now(),minute:385};
      window.raw=JSON.stringify(saved);
      careChecked();
    });
    const mine=page.getByRole('checkbox',{name:/^Water plants( Checked|$)/});
    assert(await mine.isChecked());
    assert(!(await page.getByRole('checkbox',{name:/Refill pet water/}).isChecked()));
    await mine.uncheck();
    assert(!(await mine.isChecked()));
    assert(await page.evaluate(()=>changedKey===itemKey(state.meds.items[1],today())));
    await page.getByRole('checkbox',{name:/Refill pet water/}).check();
    assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(raw).meds.checks).length),1);
    await page.getByRole('checkbox',{name:/Refill pet water/}).uncheck();
    // Both taps landed while the app was suspended, with no JS callback.
    await page.locator('nav [data-id=Plan]').click();
    await page.evaluate(()=>{
      const saved=JSON.parse(raw);
      for(const m of saved.meds.items.slice(1,3))
        saved.meds.checks[itemKey(m,today())]={name:m.name,at:Date.now(),minute:1085,source:'notification'};
      window.raw=JSON.stringify(saved);
    });
    await page.locator('nav [data-id=Meds]').click();
    assert.equal(await page.locator('.careRow input:checked').count(),2);
    assert.equal(await page.locator('.careRow').getByText(/Notification/).count(),2);
    await mine.uncheck();
    await page.getByRole('checkbox',{name:/Refill pet water/}).uncheck();
    await page.locator('nav [data-id=Plan]').click();
    assert.equal(await page.evaluate(()=>JSON.parse(raw).items.filter(i=>i.onDemand && i.lead===-1 && !('minute' in i)).length),1);
    const openWakeSchedule=async()=>{
      await page.getByText('Wake up',{exact:true}).click();
      await page.getByRole('button',{name:/Edit wake-up schedule/}).click();
    };
    await openWakeSchedule();
    await page.getByRole('switch').check();
    await page.getByText('Save',{exact:true}).click();
    await page.getByText('Got it').click();
    await openWakeSchedule();
    await page.screenshot({path:'build/MockAlarm.png'});
    await page.getByLabel('Close',{exact:true}).click();
    const routine=delta=>page.evaluate(k=>plan(state,shift(today(),k)).find(x=>x.name==='Morning routine').minute,delta);
    assert.equal(await routine(0),425);
    await page.evaluate(()=>{window.mockTime=435;refreshPlan()});
    assert.equal(await routine(0),440);
    await page.clock.setFixedTime(new Date('2026-12-15T07:25:00'));
    await page.getByText('I’m up').click();
    assert.equal(await routine(0),450);
    assert.equal(await routine(1),485);
    assert.equal(await page.evaluate(()=>state.items[0].time),420);
    await page.getByText('Morning routine',{exact:true}).click();
    assert(await page.getByText(/7:30 AM/).isVisible());
    await page.getByLabel('Close',{exact:true}).click();
    await page.getByText('Undo',{exact:true}).click();
    assert.equal(await routine(0),440);
    // Reproduce the phone showing a retained midday alarm after an earlier undo.
    await page.clock.setFixedTime(new Date('2026-12-15T17:40:00'));
    await page.evaluate(()=>{window.mockTime=735;window.nextDay=true;refreshPlan()});
    assert.equal(await routine(0),740);
    const wakeRow=page.locator('.timeline [data-act=wakeLog]');
    assert(await wakeRow.getByText('Saved alarm · Log time').isVisible());
    await wakeRow.click();
    assert(await page.getByText('No wake-up logged').isVisible());
    assert(await page.getByText(/12:15 PM alarm Dayglow saved/).isVisible());
    await page.screenshot({path:'outputs/Saved-alarm.png'});
    await page.getByText('Use 7:00 AM for today').click();
    await page.evaluate(()=>{refreshPlan();alarmDismissed(Date.now())});
    assert.equal(await routine(0),425);
    assert.equal(await routine(1),485);
    assert.equal(await page.evaluate(()=>JSON.parse(raw).items[0].ignoreAlarmDay), '2026-12-15');
    assert.equal(await page.evaluate(()=>state.wakeLog[today()]),undefined);
    await wakeRow.click();await page.getByText('Restore 12:15 PM alarm time').click();
    assert.equal(await routine(0),740);
    await page.evaluate(()=>alarmDismissed(+new Date('2026-12-15T12:15:00')));
    await page.getByRole('button',{name:'Undo dismissal'}).click();
    assert.equal(await routine(0),425);
    await wakeRow.click();
    await page.locator('[name=wakeTime]').fill('09:00');
    await page.getByText('Save wake-up').click();
    assert.equal(await routine(0),545);
    assert.equal(await routine(1),485);
    await page.getByText('Undo',{exact:true}).click();
    assert.equal(await routine(0),425);
    await wakeRow.click();await page.getByText('Restore 12:15 PM alarm time').click();
    await page.clock.setFixedTime(new Date('2026-12-15T07:25:00'));
    await page.evaluate(()=>{window.mockTime=435;window.nextDay=false;refreshPlan()});
    await openWakeSchedule();
    await page.getByRole('switch').uncheck();
    await page.getByText('Save',{exact:true}).click();
    assert.equal(await routine(0),425);
    // Cold/warm app launches without the shortcut do not count as dismissal.
    await page.evaluate(()=>refreshPlan());
    assert.equal(await routine(0),425);
    await page.evaluate(()=>alarmDismissed(Date.now()));
    assert.equal(await routine(0),450);
    assert.equal(await routine(1),425);
    assert.equal(await page.evaluate(()=>JSON.parse(raw).wakeLog[today()].alarm),true);
    await page.screenshot({path:'build/Dismissed.png'});
    await page.clock.setFixedTime(new Date('2026-12-15T07:32:00'));
    await page.evaluate(()=>alarmDismissed(Date.now()));
    assert.equal(await routine(0),450);
    await page.getByRole('button',{name:'Undo dismissal'}).click();
    assert.equal(await routine(0),425);
    await page.evaluate(()=>alarmDismissed(Date.now()));
    await page.clock.setFixedTime(new Date('2026-12-15T07:40:00'));
    await page.getByText('I’m up').click();
    assert.equal(await routine(0),465);
    await page.clock.setFixedTime(new Date('2026-12-15T07:50:00'));
    await page.evaluate(()=>alarmDismissed(Date.now()));
    assert.equal(await routine(0),465);
    await page.getByText('Undo',{exact:true}).click();
    await page.evaluate(()=>{state.items[0].days='06';save();alarmDismissed(Date.now())});
    assert.equal(await page.evaluate(()=>state.wakeLog[today()]),undefined);
    await page.evaluate(()=>{state.items[0].days=ALL;save();refreshPlan()});
    await page.getByRole('button',{name:'Reminders'}).click();
    await page.getByText('Choose an item').click();
    await page.locator('dialog').getByText('Dinner',{exact:true}).click();
    await page.locator('#notificationLead').selectOption('5');
    await page.getByText('Save notification',{exact:true}).click();
    await page.getByText('Open alarm access').click();
    assert.deepEqual(await page.evaluate(()=>requests),[false,'exact']);
    assert.equal(await page.evaluate(()=>JSON.parse(raw).items.find(i=>i.name==='Dinner').lead),5);
    await page.evaluate(()=>openReminder(itemKey(state.items[1],today())));
    assert(await page.getByText('Start routine').isVisible());
    await page.evaluate(()=>goBack());
    assert.equal(await page.locator('dialog').isVisible(),false);
    const home=page.locator('.timeline .arrivalCard');
    assert(await home.getByText('Daily chores').isVisible());
    await home.getByText('Start').click();
    assert(await page.locator('dialog').getByText('Run dishwasher').isVisible());
    assert.equal(await page.locator('dialog').getByText(/Bathroom deep clean|Kitchen deep clean|Clean floors/).count(),0);
    assert.deepEqual(await page.evaluate(()=>scheduledChores().map(c=>[c.unit,c.due])),
      await page.evaluate(()=>[['weeks',shift(today(),7)],['months',shift(today(),14)],['months',shift(today(),28)]]));
    await page.locator('dialog').getByRole('checkbox',{name:/Collect packages/}).check();
    assert(await page.locator('dialog').getByText('Start checklist · 5 min').isVisible());
    await page.getByLabel('Close',{exact:true}).click();
    assert.equal(await page.evaluate(()=>arriveFromShortcut()),true);
    assert(await page.locator('dialog').getByRole('checkbox',{name:/Collect packages/}).isChecked());
    await page.locator('dialog').getByRole('checkbox',{name:/Collect packages/}).uncheck();
    assert(await page.locator('dialog').getByText('Tidy the entryway').isVisible());
    await page.locator('dialog').getByText('Wash bedding',{exact:true}).click();
    await page.locator('dialog').getByText('Start checklist · 8 min').click();
    assert.equal(await page.evaluate(()=>JSON.parse(raw).run.steps.length),1);
    await page.clock.setFixedTime(new Date('2026-12-16T09:30:00'));
    await page.evaluate(()=>{
      window.screenQueries=[];
      AndroidPlan.bedtimeAccess=()=>window.granted?1:0;
      AndroidPlan.usageSettings=()=>requests.push('usage');
      AndroidPlan.lastScreenOff=t=>{screenQueries.push(t);return +new Date('2026-12-15T23:41:00')};
      state.items.find(i=>i.wake).sync=true;
      window.mockTime=420;window.nextDay=false;
      state.wakeLog[today()]={minute:520,alarm:true};
      save();go('History');
    });
    await page.getByRole('button',{name:'Sleep'}).click();
    await page.getByRole('button',{name:/Automatic bedtime/}).click();
    await page.screenshot({path:'outputs/Bedtime-access.png'});
    await page.locator('[data-act=bedEnable]').click();
    assert.equal(await page.evaluate(()=>requests.at(-1)),'usage');
    assert.equal(await page.evaluate(()=>screenQueries.length),0);
    await page.evaluate(()=>{window.granted=true;refreshPlan()});
    assert.deepEqual(await page.evaluate(()=>screenQueries),[+new Date('2026-12-16T07:00:00')]);
    assert(await page.getByText('11:41 PM',{exact:true}).isVisible());
    await page.screenshot({path:'outputs/Bedtimes.png'});
    await page.locator('.sleepNight [data-act=bedEdit][data-id="2026-12-16"]').click();
    await page.locator('[name=bedTime]').fill('00:12');
    await page.locator('dialog button[type=submit]').click();
    await page.evaluate(()=>refreshPlan());
    assert(await page.getByText('12:12 AM',{exact:true}).isVisible());
    assert.equal(await page.evaluate(()=>state.bedLog[today()].day),'2026-12-16');
    await page.locator('.sleepNight [data-act=bedEdit][data-id="2026-12-16"]').click();
    await page.locator('[data-act=bedRemove]').click();
    await page.locator('[data-act=bedConfirm]').click();
    await page.evaluate(()=>{retryAfter=0;refreshPlan()});
    assert.equal(await page.evaluate(()=>screenQueries.length),1);
    await page.clock.setFixedTime(new Date('2026-12-17T08:00:00'));
    await page.evaluate(()=>{
      state.items.find(i=>i.wake).sync=false;
      AndroidPlan.lastScreenOff=t=>{screenQueries.push(t);return 0};
      save();refreshPlan();
    });
    assert.equal(await page.evaluate(()=>screenQueries.length),1);
    await page.evaluate(()=>alarmDismissed(Date.now()));
    assert.equal(await page.evaluate(()=>screenQueries.at(-1)),+new Date('2026-12-17T08:00:00'));
    assert.equal(await page.evaluate(()=>state.bedLog[today()]),undefined);
    await page.evaluate(()=>{
      const day=today();
      state.wakeLog[day]={minute:480};
      state.bedLog[day]={day,minute:435,estimated:true};
      AndroidPlan.lastScreenOff=()=>+new Date('2026-12-16T23:45:00');
      retryAfter=0;refreshPlan();
    });
    assert.equal(await page.evaluate(()=>sleepMinutes(today())),495);
    await page.evaluate(()=>{
      const day=today();
      state.bedLog[day]={day,minute:440};
      retryAfter=0;refreshPlan();
    });
    assert.equal(await page.evaluate(()=>sleepMinutes(today())),40);
    assert.deepEqual(errors,[]);
    console.log('Packaged web assets passed mocked Android bridge checks.');
  } finally {await browser.close()}
})();
