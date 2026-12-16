// Only used by browser tests. Never packaged or loaded by the app.
module.exports=function seedCare() {
  const [wake,,dinner,wind,bed]=state.items;
  const feed=state.meds.feed;
  state.meds.items=[
    newMed('Take my morning medication',wake),
    {...newMed('Water plants',dinner,60,true),actionLabel:'Watered'},
    {...newMed('Refill pet water',feed,60,true),actionLabel:'Refilled'},
    newMed('Set table',dinner,0,true),
    {...newMed('Feed pet',feed,0,true),actionLabel:'Fed'},
    {...newMed('Take my bedtime medication',bed,0,true),wind:wind.id}
  ];
  save();render();
};
