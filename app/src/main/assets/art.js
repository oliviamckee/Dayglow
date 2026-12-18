'use strict';
const shapes = {
  grip:'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1',
  drops:'M3 6h3a6 6 0 0 1 6 6M6 12a6 6 0 0 1 12 0ZM7 16l-1 2m6-2v2m5-2 1 2M9 21h.1m5.9 0h.1',
  sparkles:'M10 4q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9ZM19 2v6m-3-3h6',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  palette:'M12 3a9 9 0 0 0 0 18c2 0 3-1.4 2-3-1.4-2 .1-3.5 2-3.5h1A4.4 4.4 0 0 0 21 10C21 6 17 3 12 3ZM7 12h.2M9 8h.2M13 7h.2M17 10h.2',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM11 18h2',
  light:'M12 7a5 5 0 1 0 .01 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1',
  dark:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  meds:'M4 12 12 4a5.66 5.66 0 0 1 8 8l-8 8a5.66 5.66 0 0 1-8-8ZM8 8l8 8',
  plus:'M12 5v14M5 12h14', close:'m6 6 12 12M18 6 6 18',
  up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6', right:'m9 6 6 6-6 6', left:'m15 6-6 6 6 6',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0M12 3V2',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4M16 3v4M7 14h1M12 14h1M7 17h1',
  list:'M9 6h11M9 12h11M9 18h11M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h5M12 7v5l3 2',
  sliders:'M3 7h9m4 0h5M3 17h4m4 0h10M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sun:'M3 18h18M6 21h12M6 15a6 6 0 0 1 12 0M12 3v3M4 7l2 2M20 7l-2 2M2 14h1M22 14h-1',
  meal:'M4 3v6q3 4 6 0V3M7 3v18M19 21V3q-5 3-5 11h5',
  moon:'M20 14a8.8 8.8 0 0 1-10-11A9 9 0 1 0 20 14ZM18 3v5M15.5 5.5h5',
  flag:'M5 21V4q4-2 7 0t8 0v10q-4 2-8 0t-7 0',
  heart:'M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5z',
  home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  work:'M3 7h18v13H3zM8 7V4h8v3M3 12q9 3 18 0M12 12v3',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
  edit:'m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  check:'m4 13 5 5L20 6', play:'M6 4v16l13-8Z',pause:'M8 5v14M16 5v14',
  skip:'m5 5 10 7-10 7zM19 5v14'
};
function icon(name,size=21) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="${name==='pause'?3:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
}
// Activity keys stay the same across all four offline illustration sheets.
const collections={cats:'Neon Cats',city:'Neon City',forest:'Forest Friends',haven:'Little Haven'};
const artworks={
  rise:'Sunrise',clean:'Clean up',read:'Story time',party:'Party',focus:'Focus',
  move:'Movement',food:'Cooking',rocket:'Travel',sleep:'Dreams'
};
function routineArt(item) {
  if(Object.hasOwn(artworks,item.art)) return item.art;
  if(item===state.home) return 'clean';
  const name=item.name.toLowerCase();
  if(/company|guests?|party|hosting/.test(name)) return 'party';
  if(/clean|tidy|chores?|laundry/.test(name)) return 'clean';
  if(/workout|exercise|fitness|gym|yoga|walk|running/.test(name)) return 'move';
  if(/cook|lunch|dinner|breakfast|meal|food/.test(name)) return 'food';
  if(/study|school|work|focus|desk/.test(name)) return 'focus';
  if(/travel|trip|commute|errands/.test(name)) return 'rocket';
  if(/sleep|nap/.test(name)) return 'sleep';
  if(/evening|wind down|bedtime|read/.test(name)||get(item.link)?.bedtime) return 'read';
  if(/morning|wake/.test(name)||get(item.link)?.wake) return 'rise';
  if(item.onDemand) return 'rocket';
  const t=dayMinute(item.minute??item.time);
  return t<300||t>=1080?'read':t<720?'rise':'focus';
}
function scene(key,collection='') {
  const index=Object.keys(artworks).indexOf(key);
  return `<span class="scene" data-art="${key}" ${collection?'data-set="'+collection+'"':''} style="background-position:${index%3*49.5+.5}% ${Math.floor(index/3)*49.5+.5}%" aria-hidden="true"></span>`;
}
function artPicker(item) {
  const selected=routineArt(item);
  return `<details class="artPicker"><summary>${scene(selected)}<span class="grow">Artwork<small>${item.art?'':'Auto · '}${artworks[selected]}</small></span>${icon('down',17)}</summary>
    <div>${Object.entries(artworks).map(([id,title])=>`<button type="button" data-act="art" data-id="${id}" aria-pressed="${id===selected}">${scene(id)}${title}</button>`).join('')}</div>
    ${button('art','Choose automatically','wide link')}</details>`;
}
function pickArt(id) {
  const home=panel==='afternoon',item=home?state.home:draft;
  item.art=id;
  if(home) {save();render()}
  modal.querySelector('.artPicker').outerHTML=artPicker(item);
}
