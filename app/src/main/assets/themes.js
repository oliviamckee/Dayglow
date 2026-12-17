'use strict';
// Each palette has its own surfaces so the color scheme carries through sheets and forms.
const themeTokens=['bg','surface','ink','muted','border','tint','accent','onAccent','glow'];
const palettes={
  arcade:{name:'Arcade',
    light:'f8f6ff ffffff 211839 6a617e e3def0 ece5ff 6134bc ffffff ff63ab',
    dark:'151229 221e3b f7f3ff bcb4d7 3d345d 382b5e c9a7ff 211139 ff77bb'},
  lagoon:{name:'Lagoon',
    light:'f0fbfa ffffff 102f36 486b73 c6e6e5 d5f4f0 006a68 ffffff 20b8e3',
    dark:'081f27 112f38 e0fffb 9ac4c7 274b54 16444c 59ead5 073135 54baff'},
  cherry:{name:'Cherry',
    light:'fff6f9 ffffff 401833 80556e f2dae5 fde1ef a62263 ffffff ff8862',
    dark:'26111f 381d31 fff0f8 deb1c9 57324a 55243f ff99ca 420b2d ff8960'},
  cobalt:{name:'Cobalt',
    light:'f4f8ff ffffff 122949 526987 d5e1f7 dfebff 2355b0 ffffff 28c3e9',
    dark:'0d172d 152743 eaf3ff a8bedf 304568 1c3964 87c9ff 0a2247 6dffef'},
  ember:{name:'Ember',
    light:'fff8ef ffffff 3f221d 805d50 eedfd1 ffe7d0 9b4016 ffffff ff5777',
    dark:'251815 38231d fff4df d7b6a9 51382e 563120 ffb578 381500 ff667e'},
  fern:{name:'Fern',
    light:'f7fbf3 ffffff 173a30 516f60 d9e7d7 e0f1df 166046 ffffff b5da53',
    dark:'101f1d 1a302a ecfff1 a5c7b8 334c44 234b3a 97e4a8 0a291f d5f96a'}
};
const modes={system:'System',light:'Light',dark:'Dark'};
const prefersDark=matchMedia('(prefers-color-scheme: dark)');
function appearance() {
  const {mode,palette,collection}=state.appearance||{};
  return {mode:Object.hasOwn(modes,mode)?mode:'system',palette:Object.hasOwn(palettes,palette)?palette:'arcade',
    collection:Object.hasOwn(collections,collection)?collection:'cats'};
}
function themeMode(mode) {
  return mode==='system'?((native?.nightMode?.()??prefersDark.matches)?'dark':'light'):mode;
}
function applyTheme() {
  const {mode,palette,collection}=appearance(),scheme=themeMode(mode),root=document.documentElement;
  root.dataset.set=collection;
  const colors=palettes[palette][scheme].split(' ').map(hex=>'#'+hex);
  root.dataset.mode=scheme;
  root.dataset.palette=palette;
  root.style.colorScheme=scheme;
  themeTokens.forEach((key,i)=>root.style.setProperty('--'+key,colors[i]));
  $('meta[name="theme-color"]').content=colors[0];
  native?.windowColors?.(colors[0],scheme==='dark');
  if(panel==='appearance') showAppearance();
}
prefersDark.addEventListener('change',()=>{if(appearance().mode==='system') applyTheme()});
function showAppearance() {
  const {mode,palette,collection}=appearance(),scheme=themeMode(mode);
  const choice=(act,id,active,body)=>`<button type="button" data-act="${act}" data-id="${id}" aria-pressed="${active}">${body}</button>`;
  show('appearance','Appearance',`<h3>Display</h3>
    <div class="modeOptions">${Object.entries(modes).map(([id,name])=>
      choice('mode',id,mode===id,icon(id==='system'?'phone':id,18)+name)).join('')}</div>
    <h3>Artwork</h3>
    <div class="collections">${Object.entries(collections).map(([id,name])=>
      choice('collection',id,collection===id,`<span class="artStrip">${['rise','clean','read'].map(a=>scene(a,id)).join('')}</span>
        <span>${name}${id===collection?icon('check',16):''}</span>`)).join('')}</div>
    <h3>Color scheme</h3>
    <div class="swatches">${Object.entries(palettes).map(([id,data])=>{
      const colors=data[scheme].split(' ');
      const swatch=[6,8,5].map(n=>`<i style="background:#${colors[n]}"></i>`).join('');
      return choice('palette',id,palette===id,`<span>${swatch}</span>${data.name}${id===palette?icon('check',17):''}`);
    }).join('')}</div>
    ${native?.updateStatus?button('updates',icon('download',18)+'App updates <small>v'+esc(updateInfo().installed)+'</small>'+icon('right',17),'line appVersion'):''}
    ${button('close','Done','wide green')}`);
}
function updateInfo() {
  return JSON.parse(native.updateStatus());
}
function updateView(u) {
  const percent=u.progress>=0?` ${Number(u.progress)}%`:'';
  const version=esc(u.available);
  const details={
    downloading:['Downloading'+percent,u.permission?'Dayglow will check the file and open the Android installer.':
      'Android may ask you to allow installs from Dayglow. Return here after approving.'],
    verifying:['Checking update…','Verifying the file and its signing certificate.'],
    settings:['Waiting for permission','Allow installs from Dayglow in Android settings, then come back.'],
    preparing:['Opening installer…','Android will ask you to approve the update.'],
    confirm:['Waiting for Android','Confirm the update in the Android installer.'],
    ready:['Ready to install','The download is saved. Tap Install to continue.','Install'],
    permission:['Permission needed','Allow installs from Dayglow, then return to the app. Your current version still works.','Open settings'],
    blocked:['Android blocked this update','Check your device’s installation policy. Your current version is still installed.','Try again'],
    storage:['Not enough space','Free up space on your phone, then try again.','Try again'],
    invalid:['Update couldn’t be verified','The file didn’t match this app or release. Nothing was installed. Check for a new release.','Retry download'],
    failed:['Download interrupted','Check your connection and free space, then try again.','Retry download'],
    installFailed:['Installation interrupted','Your current version is still installed. Try again or open the GitHub release.','Try again']
  }[u.phase];
  if(details) return {title:details[0],hint:details[1],action:details[2],busy:!details[2]};
  return {title:`Dayglow ${version} is available`,action:u.downloadable?'Update':'',
    hint:!u.downloadable?'Open the release to see the available installation options.':
      u.permission?'Dayglow will download and verify the update. Tap Update when Android asks.':
      'On the first update, allow installs from Dayglow in Android settings, then come back to confirm.'};
}
function updateBanner() {
  const u=updateInfo();
  if(!u.available && u.justUpdated) return `<div class="updateBanner">
    ${button('updates',icon('check',18)+'Updated to Dayglow '+esc(u.installed))}
    ${ib('acknowledgeUpdate','close','Dismiss update confirmation')}
  </div>`;
  if(!u.available || u.available===u.dismissed) return '';
  const view=updateView(u);
  const quick=!u.checking && u.downloadable && (!u.phase||u.phase==='ready');
  return `<div class="updateBanner">
    ${button('updates',icon('download',18)+(u.phase?view.title:'Dayglow '+esc(u.available)+(quick?'':' is available'))+icon('right',16))}
    ${quick?button('installUpdate',view.action,'quickUpdate','',u.available):''}
    ${view.busy?'':ib('dismissUpdate','close','Dismiss this update',u.available)}
  </div>`;
}
function updateStatusChanged() {
  const slot=$('#updateNotice');
  if(slot) slot.innerHTML=updateBanner();
  if(panel==='updates') showUpdates();
}
function showUpdates() {
  const u=updateInfo(),view=updateView(u);
  const title=u.available?view.title:
    u.checking?'Checking for updates…':u.justUpdated?'Dayglow '+esc(u.installed)+' is installed':
    u.failed?'Couldn’t reach GitHub':u.checked?'You’re up to date':'Dayglow '+esc(u.installed);
  const last=u.checked?new Date(u.checked).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
  show('updates','App updates',`<section class="versionCard" aria-live="polite">
    ${icon(u.available?'download':u.checked&&!u.failed&&!u.checking?'check':'phone',26)}
    <strong>${title}</strong>
    ${u.checked?`<small>Installed ${esc(u.installed)} · Last checked ${esc(last)}</small>`:''}
    ${u.failed&&!u.checking&&!view.busy?'<p>Couldn’t refresh the release. Check your connection.</p>':''}
    ${u.available?`${view.busy?`<progress max="100" aria-label="Update progress" ${u.phase==='downloading'&&u.progress>=0?'value="'+Number(u.progress)+'"':''}></progress>`:''}
      <p>${view.hint}</p>
      ${view.action&&!u.checking?button('installUpdate',view.action,'wide green','',u.available):''}
      ${view.busy?'':button('releaseNotes',u.downloadable?'View release notes':'Open release on GitHub','wide soft')}`:''}
    ${view.busy?'':`<button class="wide soft" data-act="checkUpdates" ${u.checking?'disabled':''}>${u.checking?'Checking…':u.failed?'Try again':'Check now'}</button>`}
    </section>
    <label class="syncToggle updateSwitch">Check automatically
      <input type="checkbox" id="autoUpdates" role="switch" ${u.automatic?'checked':''}></label>
    <p>Dayglow checks GitHub about once a day when you open the app. You decide when to update. Your plan stays on your phone.</p>`);
}
function setTheme(key,value) {
  state.appearance={...appearance(),[key]:value};
  applyTheme();
  save();
}
