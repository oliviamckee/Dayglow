const test=require('./preview');
const assert=require('node:assert/strict');
const fs=require('node:fs');
test(async page=>{
  const target=process.argv.includes('--docs')?'docs':'outputs';
  fs.mkdirSync(target,{recursive:true});
  const tap=name=>page.getByRole('button',{name,exact:true}).click();
  const read=expr=>page.evaluate(expr=>eval(expr),expr);
  await page.clock.setFixedTime(new Date('2027-03-03T09:00:00'));
  await page.setViewportSize({width:390,height:980});
  await page.reload();
  assert(await read('!state.meds.items.length && !Object.keys(state.meds.checks).length && state.items.every(i=>i.lead<0)'));
  for(const [key,name] of Object.entries(await read('collections'))) {
    await tap('Appearance');
    await tap(['city','cats'].includes(key)?'Dark':'Light');
    await tap({cats:'Arcade',forest:'Fern',city:'Cobalt',haven:'Ember'}[key]);
    await tap(name);await tap('Done');await page.reload();
    assert.equal(await read('appearance().collection'),key);
    assert.deepEqual(await read('Array.from(document.querySelectorAll("article .scene"),s=>s.dataset.art)'),['rise','clean','read']);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:target+'/'+key+'.png'});
  }
  await tap('Meds');
  await tap('Add a care item');
  const dialog=page.locator('dialog');
  await dialog.locator('[name=name]').fill('Test reminder');
  assert.equal(await dialog.locator('[name=alert]').inputValue(),'off');
  await tap('Save');await page.reload();await tap('Meds');
  assert(await page.getByText('Test reminder',{exact:true}).isVisible());
  assert.equal(await read('state.meds.items.length'),1);
  console.log('Clean install, four art collections, opt-in alerts and custom care persistence passed.');
});
