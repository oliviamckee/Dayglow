const assert=require('node:assert/strict');
const test=require('./preview');
test(async page=>{
  await page.evaluate(require('./care-fixture'));
  const tap=name=>page.getByRole('button',{name,exact:true}).click();
  const read=expr=>page.evaluate(expr=>eval(expr),expr);
  const shot=name=>page.screenshot({path:'outputs/'+name+'.png'});
  const sheet=page.locator('dialog');
  const art=()=>page.locator('article .scene').evaluateAll(nodes=>nodes.map(n=>n.dataset.art));
  await page.clock.setFixedTime(new Date('2026-12-16T12:35:00'));
  await page.emulateMedia({colorScheme:'dark'});
  await page.reload();
  assert.deepEqual(await art(),['rise','clean','read']);
  assert.equal(await read('document.documentElement.dataset.mode'),'dark');
  await page.setViewportSize({width:390,height:1000});
  await shot('Dark-plan');await tap('Appearance');await shot('Appearance');
  for(const mode of ['Light','Dark']) {
    await tap(mode);
    for(const palette of ['Lagoon','Cherry','Ember','Fern','Cobalt','Arcade']) {
      await tap(palette);
      assert.equal(await read('document.documentElement.dataset.palette'),palette.toLowerCase());
      assert.equal(await read('document.documentElement.dataset.mode'),mode.toLowerCase());
    }
  }
  await tap('Done');await page.emulateMedia({colorScheme:'light'});await page.reload();
  assert.equal(await read('document.documentElement.dataset.mode'),'dark');
  await tap('Routines');await shot('Dark-routines');
  await tap('Edit Morning routine');
  await sheet.locator('summary').click();await shot('Artwork');await tap('Focus');await tap('Save');
  await page.reload();assert.deepEqual(await art(),['focus','clean','read']);
  await tap('Routines');await tap('Edit Morning routine');
  await sheet.locator('summary').click();await tap('Choose automatically');await tap('Save');
  await tap('Edit Afternoon routine');await sheet.locator('summary').click();await tap('Movement');
  await tap('Close');await page.reload();
  assert.deepEqual(await art(),['rise','move','read']);
  const lunch='itemKey(state.items.find(i=>i.name==="Lunch"),today())';
  await read('openReminder('+lunch+')');
  assert.equal(await sheet.locator('[data-prop=name]').count(),0);
  assert.equal(await sheet.locator('[name=eaten]').inputValue(),'12:35');
  await shot('Meal');await sheet.locator('[name=eaten]').fill('12:18');
  await tap('Mark as eaten');await page.reload();
  assert.equal(await read('mealLog['+lunch+']'),738);
  assert.equal(await read('state.items.find(i=>i.name==="Lunch").time'),720);
  await tap('Lunch logged at 12:18 PM');await tap('Undo check-in');
  await tap('Mark Lunch as eaten');assert.equal(await read('mealLog['+lunch+']'),755);
  await read('openReminder(itemKey(state.meds.items.find(m=>m.name==="Feed pet"),today()))');
  await tap('Mark Dinner as eaten');
  assert.equal(await page.locator('[data-med]:checked').count(),0);
  assert.deepEqual(await read('state.meds.checks'),{});
  await page.reload();await tap('Dinner logged at 12:35 PM');await tap('Close');
  await tap('Appearance');await tap('System');await tap('Lagoon');await tap('Done');
  await page.reload();assert.equal(await read('document.documentElement.dataset.mode'),'light');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.mode==='dark');
  await page.clock.setFixedTime(new Date('2026-12-17T12:35:00'));await page.reload();
  assert.equal(await page.locator('[data-act=ate]').count(),2);
  assert.equal(await read('Object.keys(mealLog).length'),2);
  console.log('Dayglow palettes, dark mode, artwork, meal check-ins, overnight reset and care isolation passed.');
});
