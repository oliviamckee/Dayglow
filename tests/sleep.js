const test=require('./preview');
const assert=require('node:assert/strict');
test(async page=>{
  await page.evaluate(require('./care-fixture'));
  const read=expr=>page.evaluate(expr=>eval(expr),expr);
  const dialog=page.locator('dialog');
  const act=a=>page.locator('[data-act="'+a+'"]:visible').first().click();
  const field=n=>dialog.locator('[name="'+n+'"]');
  const save=()=>dialog.locator('button[type=submit]').click();
  const average=page.locator('.sleepAverage strong');
  const row=day=>page.locator('.sleepNight[data-morning="'+day+'"]');
  await page.clock.setFixedTime(new Date('2026-12-16T10:40:00'));
  await page.reload();
  const id=await read('state.items[3].id');
  await read(`{
    delete state.routineNamesUpdated;
    state.items[3].name='Wind down';
    const key=state.items[3].id+'@2026-12-14';
    state.log[key]={key,name:'Wind down',results:[],at:1,done:true};
    state.run={...begin(state.items[1],today()),key:'home-old@'+today(),home:true,name:'I’m home'};
    state.items.push({...newItem('routine','My quiet evening'),link:state.items[4].id,relation:'before'});
    state.bedLog={
      '2026-12-13':{day:'2026-12-12',minute:1320},
      '2026-12-14':{day:'2026-12-13',minute:1410},
      '2026-12-15':{day:'2026-12-15',minute:15},
      '2026-12-16':{day:'2026-12-15',minute:1395,estimated:true,source:'alarm',before:420}};
    state.wakeLog={'2026-12-13':{minute:480},'2026-12-14':{minute:420},
      '2026-12-15':{minute:450},'2026-12-16':{minute:480,alarm:true}};
    save();
  }`);
  await page.reload();
  assert.equal(await read('state.run.name'),'Afternoon routine');
  assert.equal(await read('state.items[3].name'),'Evening routine');
  assert.equal(await read('state.items.at(-1).name'),'My quiet evening');
  assert.equal(await read('Object.values(state.log)[0].name'),'Evening routine');
  assert.equal(await read('state.meds.items.at(-1).wind'),id);
  assert.equal(await read('state.meds.items.at(-1).lead'),20);
  await read('state.run=null;save();render()');
  await page.locator('nav [data-id=History]').click();
  await page.getByRole('button',{name:'Sleep',exact:true}).click();
  assert.equal(await average.textContent(),'7h 50m');
  assert.equal(await row('2026-12-15').locator('strong').textContent(),'7h 15m');
  assert.equal(await row('2026-12-16').locator('strong').textContent(),'8h 45m');
  assert(await row('2026-12-16').getByText('Alarm dismissed').isVisible());
  assert(await page.getByText('3 nights logged').isVisible());
  await page.setViewportSize({width:390,height:900});
  await page.locator('nav .active').waitFor();
  await page.screenshot({path:'outputs/Sleep.png'});
  await page.getByRole('button',{name:'Previous sleep week'}).click();
  assert.equal(await average.textContent(),'10h 0m');
  await page.getByRole('button',{name:'Next sleep week'}).click();
  await row('2026-12-16').locator('[data-act=wakeLog]').click();
  await field('wakeTime').fill('08:30');await save();
  assert.equal(await average.textContent(),'8h 0m');
  await row('2026-12-16').locator('[data-act=bedEdit]').click();
  await field('bedTime').fill('00:30');await save();
  assert.equal(await average.textContent(),'7h 35m');
  await row('2026-12-16').locator('[data-act=wakeLog]').click();
  await act('clearWake');
  assert.equal(await average.textContent(),'7h 23m');
  assert(await row('2026-12-16').getByText('Add wake-up').isVisible());
  await read(`state.wakeLog={'2026-12-16':{minute:5}};render()`);
  assert.equal(await average.textContent(),'—');
  assert(await row('2026-12-16').getByText('Check times').isVisible());
  await read(`delete state.bedLog[today()];state.wakeLog[today()].minute=510;render()`);
  await row('2026-12-16').getByText('Add bedtime').click();
  assert.equal(await field('night').inputValue(),'2026-12-15');
  await field('bedTime').fill('23:51');await save();
  assert.equal(await average.textContent(),'8h 39m');
  for(const width of [320,360,412,600]) {
    await page.setViewportSize({width,height:740});
    assert(await read('document.documentElement.scrollWidth<=innerWidth'));
  }
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTimezoneOverride',{timezoneId:'America/Chicago'});
  for(const [day,hours] of [['2026-03-08',7],['2026-11-01',9]]) {
    assert.equal(await read(`state.bedLog['${day}']={day:shift('${day}',-1),minute:1380};state.wakeLog['${day}']={minute:420};sleepMinutes('${day}')`),60*hours);
  }
  console.log('Weekly estimates, after midnight, DST, incomplete pairs, edits and routine naming passed.');
});
