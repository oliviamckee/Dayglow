// Render the Android vector paths at different launcher sizes for visual review.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const read=name=>fs.readFileSync('app/src/main/res/'+name+'.xml','utf8');
const sky=read('values/colors').match(/name="neon_sky">([^<]+)/)[1];
function icon(file,size,radius,bg=sky) {
  const paths=read('drawable/'+file).match(/<path\s[^>]+>/g);
  const svg=paths.map(p=>{
    const attr=(name,d)=>p.match(new RegExp('android:'+name+'="([^"]+)"'))?.[1]??d;
    const path=attr('pathData');
    assert(path);
    return `<path d="${path}" fill="${attr('fillColor','none')}" fill-rule="${attr('fillType')==='evenOdd'?'evenodd':'nonzero'}"
      stroke="${attr('strokeColor','none')}" stroke-width="${attr('strokeWidth',0)}"
      stroke-linecap="${attr('strokeLineCap','butt')}" stroke-linejoin="${attr('strokeLineJoin','miter')}"/>`;
  }).join('');
  return `<svg width="${size}" height="${size}" viewBox="18 18 72 72" style="background:${bg};border-radius:${radius}%">${svg}</svg>`;
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:480,height:224}});
    await page.setContent(`<body style="margin:0;display:flex;align-items:center;gap:16px">
      ${icon('dayglow',224,29)}${icon('dayglow',64,50)}${icon('dayglow',40,29)}${icon('skyline',64,50,'#30544f')}`);
    fs.mkdirSync('outputs',{recursive:true});
    await page.locator('svg').first().screenshot({path:'outputs/Dayglow-icon.png',omitBackground:true});
    await page.screenshot({path:'outputs/Icon-sizes.png'});
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
