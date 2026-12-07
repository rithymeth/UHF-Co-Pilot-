import {ROLES,SCENES,STAGES,initialWorld,selectRole,choices,advance} from './world.mjs';
let world=initialWorld(), voice=false;
const $=id=>document.getElementById(id);
const role=$('role');
for(const [id,r] of Object.entries(ROLES)){const option=document.createElement('option');option.value=id;option.textContent=r.name;role.append(option);}
function speak(entry){
 if(!voice||!('speechSynthesis' in window)||!entry)return;
 speechSynthesis.cancel();
 const utterance=new SpeechSynthesisUtterance(entry.speaker+'. '+entry.text);utterance.lang='en-US';utterance.rate=.94;utterance.pitch=entry.speaker==='STATION'?.9:1.04;speechSynthesis.speak(utterance);
}
function render(){
 const r=ROLES[world.role],s=SCENES[world.stage];
 role.value=world.role;$('roleDetail').textContent=r.subtitle;$('station').textContent=r.station;$('stationSubtitle').textContent=r.subtitle;
 $('scene').dataset.weather=world.weather;$('scene').dataset.route=world.route;$('scene').dataset.stage=world.stage;
 $('weather').textContent=world.weather;$('sceneTitle').textContent=s.title;$('sceneDetail').textContent=s.detail;
 $('sceneIndex').textContent='SCENE '+String(STAGES.indexOf(world.stage)+1).padStart(2,'0');
 $('craft').style.transform='translate('+s.x+'px,'+s.y+'px)';
 $('clock').textContent=String(Math.floor(world.minutes/60)).padStart(2,'0')+':'+String(world.minutes%60).padStart(2,'0');
 $('route').textContent=world.stage==='diverted'?'ALTERNATE':world.route.toUpperCase();$('confidence').textContent=world.confidence+'%';$('turn').textContent=String(world.turn).padStart(2,'0');
 const history=$('history');history.replaceChildren();for(const e of world.history){const row=document.createElement('div');row.className='transmission'+(e.speaker==='YOU'?' player':'');const name=document.createElement('span');name.textContent=e.speaker;const text=document.createElement('p');text.textContent=e.text;row.append(name,text);history.append(row);}history.scrollTop=history.scrollHeight;
 const list=$('choices');list.replaceChildren();const options=choices(world);for(const option of options){const btn=document.createElement('button');btn.className='choice';const title=document.createElement('strong');title.textContent=option.label;const detail=document.createElement('span');detail.textContent=option.detail;btn.append(title,detail);btn.addEventListener('click',()=>{const next=advance(world,option.id);if(next===world)return;world=next;render();speak(world.history.at(-1));$('choices').focus({preventScroll:true});});list.append(btn);}
 list.tabIndex=-1;if(!options.length){const end=document.createElement('p');end.className='ending';end.textContent=world.stage==='complete'?'EXPEDITION COMPLETE · Your story reached the research station.':'ALTERNATE ENDING · Your story concluded at another station.';list.append(end);}
}
role.addEventListener('change',()=>{world=selectRole(world,role.value);render();});
$('restart').addEventListener('click',()=>{world=selectRole(initialWorld(),world.role);if('speechSynthesis' in window)speechSynthesis.cancel();render();});
if(!('speechSynthesis' in window)){$('voice').disabled=true;$('voice').textContent='VOICE UNAVAILABLE';}
$('voice').addEventListener('click',()=>{voice=!voice;$('voice').ariaPressed=String(voice);$('voice').textContent=voice?'VOICE ON':'VOICE OFF';if(!voice)speechSynthesis.cancel();else speak(world.history.at(-1));});
render();
