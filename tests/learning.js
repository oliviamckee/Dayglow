const test=require('./preview');
const assert=require('node:assert/strict');
test(async page=>{
  let now=new Date('2026-12-15T16:45:00');
  const pass=async seconds=>{now=new Date(+now+seconds*1000);await page.clock.setFixedTime(now)};
  const read=s=>page.evaluate(expression=>eval(expression),s);
  const act=a=>page.locator('[data-act="'+a+'"]').first().click();
  const pick=()=>page.locator('.arrivalCard .cardTitle').click();
  const sheet=page.locator('dialog');
  const bathroom=()=>sheet.getByRole('checkbox',{name:/Bathroom deep clean/});
  const projected=()=>read('duration(state.home.chores[4])');
  const first=()=>read('learned(state.home.chores[4].steps[0])');
  await pass(0);await page.reload();
  assert.equal(await projected(),34);
  // Bring the bathroom clean forward for today's timing test.
  await read('state.home.after=[{name:"Take a shower",min:15}];state.home.chores[4].due=today();save();render()');
  await pick();
  await bathroom().check();
  await sheet.getByRole('button',{name:'Edit Bathroom deep clean'}).click();
  await page.screenshot({path:'outputs/Edit-cleaning.png'});
  await sheet.getByText('Save',{exact:true}).click();
  assert(await bathroom().isChecked());
  await page.screenshot({path:'outputs/Choose-chores.png'});
  await act('startHome');
  assert.equal(await page.locator('.checkRow').count(),7);
  assert.equal(await page.locator('#count,.dial').count(),0);
  await page.screenshot({path:'outputs/Bathroom.png'});
  // Six steps totaling 36 min instead of the initial 34 min. Exclude a 10 min break.
  await pass(120);await act('pause');await pass(600);await page.reload();
  await act('runner');await act('pause');await pass(180);await act('done');
  for(const min of [12,6,5,6,2,15]){await pass(min*60);await act('done')}
  assert.deepEqual(await first(),{seconds:300,count:1});
  assert.equal(await projected(),36);
  await act('close');
  await pass(31*86400);
  await read('refreshPlan()');
  await pick();await bathroom().check();
  assert.equal(await sheet.locator('[data-act="startHome"]').textContent(),'Start checklist · 51 min');
  await act('startHome');
  // Two samples of 5 and 9 minutes should give 7. Step two is skipped.
  await pass(540);await act('done');await pass(65);await act('skip');
  for(const min of [6,5,6,2,15]) {await pass(min*60);await act('done')}
  assert.equal(await projected(),38);
  assert.deepEqual(await first(),{seconds:840,count:2});
  assert.equal(await read('learned(state.home.chores[4].steps[1]).count'),1);
  await sheet.getByText('Exclude',{exact:true}).first().click();
  assert.equal(await projected(),36);
  await sheet.getByText('Include',{exact:true}).first().click();
  await act('close');await page.reload();
  assert.equal(await projected(),38);
  await page.getByText('History',{exact:true}).click();
  await page.getByText('Averages',{exact:true}).click();
  await page.getByText('Bathroom deep clean',{exact:true}).click();
  assert(await page.getByText('Average 7 min · 2 recordings').isVisible());
  await page.screenshot({path:'outputs/Averages.png'});
  await page.getByText('Plan',{exact:true}).click();
  await pick();await bathroom().check();await act('startHome');
  await pass(60);await act('activate');await pass(120);await act('done');await pass(180);await act('done');
  assert.deepEqual(await read('state.run.results.map(s=>s.elapsed)'),[120,240]);
  assert(await read('state.run.steps.at(-1).shower'));
  console.log('Quiet checklist, switched steps, pause/reload, averages, skipped steps and exclusions passed.');
});
