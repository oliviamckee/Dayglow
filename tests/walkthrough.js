const test=require('./preview');
const assert=require('node:assert/strict');
test(async page=>{
  await page.evaluate(require('./care-fixture'));
  const tap=name=>page.getByRole('button',{name,exact:true}).click();
  const act=a=>page.locator('[data-act='+a+']:visible').first().click();
  const snap=name=>page.screenshot({path:'outputs/'+name+'.png'});
  let now=new Date('2026-12-15T08:00:00');
  const advance=async seconds=>{
    now=new Date(+now+seconds*1000);
    await page.clock.setFixedTime(now);
  };
  await advance(0);await page.reload();
  await tap('History');
  await snap('History-empty');
  await tap('Averages');
  await tap('View today’s plan');
  await tap('Add to daily plan');await snap('Add');
  await act('newTime');await tap('Close');
  for(let i=0;i<2;i++) {
    await page.locator('article').filter({hasText:'Morning routine'}).getByText('Start').click();
    for(const seconds of [120,180,420,300+i*30]) {
      await advance(seconds);await act('done');
    }
    await tap('Close');
    if(!i) {await advance(86400);await page.reload()}
  }
  await tap('Meds');
  await tap('Add a care item');await tap('Close');
  await tap('Log past dose');
  await page.locator('dialog [name=item]').selectOption({label:'Take my morning medication'});
  await page.locator('dialog [name=actualTime]').fill('08:04');
  await tap('Save check-in');await tap('Close');
  assert(await page.getByText('1 of 6 checked').isVisible());
  await snap('Meds-today');
  await tap('History');await tap('Care log');
  assert(await page.locator('dialog').getByText(/8:04 AM/).isVisible());
  await tap('Close');await tap('Sessions');
  assert.deepEqual(await page.locator('.sessionDay h3').allTextContents(),['Today · Dec 16','Yesterday · Dec 15']);
  assert(await page.getByText('4 of 4 steps · 17 min 30 sec').isVisible());
  await snap('History');
  await act('summary');
  assert.equal(await page.locator('dialog .result > small:last-child').count(),4);
  await snap('Review');await tap('Close');
  await tap('Averages');
  const group=page.locator('details.averageGroup');
  assert.equal(await group.locator('.line:visible').count(),0);
  await group.locator('summary').click();
  assert(await group.getByText('Average 5 min 15 sec · 2 recordings').isVisible());
  await tap('Plan');await act('choose');
  await page.locator('#pick').fill('2026-09-30');await act('pick');
  for(const width of [320,360,390,412,600]) {
    await page.setViewportSize({width,height:700});
    const positions=()=>page.locator('nav button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().x));
    const fixed=await positions();
    assert.equal(fixed.length,4);
    for(const name of ['Plan','Routines','Meds','History']) {
      if(!await page.locator('nav [aria-current=page][data-id='+name+']').count()) await tap(name);
      assert.deepEqual(await positions(),fixed);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(name==='Plan') {
        assert(await page.locator('h1.weekday').evaluate(el=>el.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight))));
        if(width===320) await snap('Narrow-plan');
      }
    }
  }
  console.log('Fresh history, two sample days, past dose, compact averages and stable navigation passed.');
});
