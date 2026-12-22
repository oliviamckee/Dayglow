const {chromium}=require('playwright-core');
const fs=require('node:fs'), path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve('app/src/main/assets');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const embed=(name,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(root,name)).toString('base64');
const css=read('style.css').replace('jakarta.woff2',embed('jakarta.woff2','font/woff2')).replace(/\w+\.webp/g,name=>embed(name,'image/webp'));
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>').replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>');
fs.mkdirSync('outputs',{recursive:true});
const notices=fs.readFileSync('NOTICE','utf8')+'\n'+fs.readFileSync('LICENSE','utf8')+'\n'+read('FONT-LICENSE.txt');
fs.writeFileSync('outputs/Dayglow.html',html+'\n<!--\n'+notices.replaceAll('--','- -')+'\n-->\n');
fs.copyFileSync(path.join(root,'FONT-LICENSE.txt'),'outputs/FONT-LICENSE.txt');
const url=pathToFileURL(path.resolve('outputs/Dayglow.html')).href;
async function browserTest(task) {
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',err=>{errors.push(err.message);console.error(err)});
    page.setDefaultTimeout(3000);
    await page.goto(url);
    await page.evaluate(()=>document.fonts.ready);
    await task(page);
    if(errors.length) throw Error(errors);
  } finally {await browser.close()}
}
module.exports=browserTest;
if(require.main===module) browserTest(async page=>{
  await page.screenshot({path:'outputs/Plan.png'});
  await page.getByText('Morning routine',{exact:true}).click();
  await page.getByText('Edit routine').click();
  await page.screenshot({path:'outputs/Edit.png'});
});
