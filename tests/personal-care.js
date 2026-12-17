const test=require('./preview');
const assert=require('node:assert/strict');
test(async page=>{
  const read=expr=>page.evaluate(s=>eval(s),expr);
  const dialog=page.locator('dialog');
  const tap=name=>page.getByRole('button',{name,exact:true}).click();
  const act=id=>dialog.locator('[data-act="'+id+'"]').first().click();
  const save=()=>dialog.locator('button[type=submit]').click();
  const pick=name=>dialog.getByRole('checkbox',{name}).check();
  const home=page.locator('.arrivalCard');
  const open=()=>home.locator('.cardTitle').click();
  const setWidth=async width=>{
    await page.setViewportSize({width,height:885});
    assert(await read('modal.scrollWidth<=modal.clientWidth'));
  };
  await page.clock.setFixedTime(new Date('2027-03-03T16:45:00'));
  await page.reload();
  await open();
  assert(await dialog.locator('[data-act=startHome]').isDisabled());
  await pick(/Collect packages/);
  await act('startHome');
  assert.deepEqual(await read('state.run.steps.map(s=>s.name)'),['Collect packages']);
  await page.locator('[data-act=done]').click();
  await act('close');
  assert(await home.getByRole('button',{name:'Done'}).isVisible());
  // Simulate the previous release with a customized shower and a learned time.
  await read(`{
    delete state.home.after;state.home.shower=21;
    state.log.sample={key:'home-old@2027-03-02',at:Date.now()-86400000,done:true,name:'Afternoon routine',
      results:[{sid:'home-shower',name:'Take a shower',elapsed:720,shower:true}]};
    save();
  }`);
  await page.reload();
  assert.deepEqual(await read('[state.home.after[0].min,minutesFor(state.home.after)]'),[21,12]);
  await tap('Routines');
  const move=async()=>{
    await tap('Edit Morning routine');await act('personalCare');
    await pick(/Take a shower/);
    await dialog.locator('[name=source]').selectOption('home');
    await pick(/Apply deodorant/);await save();
  };
  await move();await act('close');
  assert.equal(await read('state.home.after.length'),1);
  await move();await save();await page.reload();
  assert.deepEqual(await read('state.home.after'),[]);
  assert.deepEqual(await read('state.items[1].steps.slice(-2).map(s=>[s.name,minutesFor([s])])'),
    [['Take a shower',12],['Apply deodorant',1]]);
  await tap('Routines');await tap('Edit Evening routine');await act('personalCare');
  await setWidth(320);await setWidth(390);await page.setViewportSize({width:390,height:980});
  assert(await dialog.getByRole('checkbox',{name:/Brush teeth/}).isDisabled());
  await tap('Select all · Skincare');await tap('Clear · Skincare');
  await pick(/Wash face/);await pick(/Moisturize/);
  await page.screenshot({path:'outputs/Personal-care.png'});
  await save();await save();
  assert.deepEqual(await read('state.items[3].steps.slice(-2).map(s=>s.name)'),['Wash face','Moisturize']);
  assert.equal(await read('state.items[3].minute'),1350-24);
  await tap('Add on-demand routine');await act('personalCare');
  await tap('Select all · Skincare');await save();await save();
  assert(await read('state.items.at(-1).onDemand&&state.items.at(-1).name==="Skincare"&&state.items.at(-1).steps.length===4'));
  await tap('Edit Afternoon routine');await act('editAfter');await act('personalCare');
  await pick(/Take a shower/);await pick(/Dry hair/);
  assert.equal(await dialog.locator('[name=source]').inputValue(),'');
  await save();
  await dialog.locator('[data-prop=min-0]').fill('17');
  await save();
  assert(await read('state.items[1].steps.some(isShower)&&state.home.after[0].sid!=="home-shower"'));
  await act('arrive');await pick(/Wash clothes/);await act('startHome');
  assert.deepEqual(await read('state.run.steps.map(s=>s.min)'),[5,17,10]);
  await tap('End');await tap('End routine');await tap('Routines');
  await tap('Edit Afternoon routine');await act('editAfter');
  await dialog.locator('[data-act=remove]').last().click();await act('remove');await save();
  await page.reload();
  assert.equal(await read('state.home.after.length'),0);
  console.log('Personal care templates, migration, moving, copying, cancellation and chores-only sessions passed.');
});
