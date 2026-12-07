// Pure, deterministic fictional scenario rules; no real-world flight procedures.
export const ROLES = {
 pilot:{name:'Pilot',station:'FLIGHT DECK',speaker:'RIO',subtitle:'Choose how the fictional journey unfolds.'},
 rio:{name:'RIO / rear-seat crew',station:'CREW STATION',speaker:'PILOT',subtitle:'Review fictional events and coordinate with the crew.'},
 tower:{name:'Tower coordinator',station:'STATION CONTROL',speaker:'FLIGHT CREW',subtitle:'Coordinate the fictional destination and arrival story.'}
};
export const STAGES = ['hangar','departure','crossing','weather','arrival','complete','diverted'];
export const SCENES = {
 hangar:{title:'Skyhaven base',detail:'A research delivery is ready at the fictional island station.',x:105,y:295,weather:'CLEAR'},
 departure:{title:'Beyond the island',detail:'The crew leaves Skyhaven and sees the coast open ahead.',x:235,y:190,weather:'CLEAR'},
 crossing:{title:'Island passage',detail:'Two scenic story routes lead toward the research station.',x:385,y:148,weather:'CLEAR'},
 weather:{title:'Changing conditions',detail:'Clouds gather over the imaginary island route.',x:515,y:160,weather:'CLOUDY'},
 arrival:{title:'Harbor research station',detail:'The destination comes into view and the crew checks in.',x:730,y:216,weather:'CLEAR'},
 complete:{title:'Delivery complete',detail:'The fictional expedition has reached the research station.',x:860,y:295,weather:'CLEAR'},
 diverted:{title:'Alternate harbor',detail:'The expedition concludes at a different fictional station.',x:780,y:295,weather:'CLEAR'}
};
export function initialWorld(){return {stage:'hangar',role:'pilot',route:'island',minutes:0,confidence:60,weather:'CLEAR',holds:0,turn:0,lastChoice:'',history:[{speaker:'STATION',text:'Welcome to Skyhaven. The research delivery is ready. Select your role and make a decision.'}]};}
export function selectRole(world,role){return Object.hasOwn(ROLES,role)?{...world,role}:world;}
const choice=(id,label,detail)=>({id,label,detail});
export function choices(w){
 const role=w.role, crew=role==='rio', tower=role==='tower';
 switch(w.stage){
 case 'hangar': return [choice('begin',tower?'Open expedition scenario':crew?'Confirm crew readiness':'Begin expedition','Advance to the departure scene.'),choice('review',tower?'Review station checklist':crew?'Crew readiness review':'Review mission','Gain confidence; the world clock advances.')];
 case 'departure': return [choice('continue',tower?'Acknowledge departure':crew?'Report coast in view':'Continue expedition','Move to the island passage.'),choice('review','Take a moment','Spend time reviewing the fictional scene.')];
 case 'crossing': return [choice('island',tower?'Suggest island story route':crew?'Recommend island route':'Choose island route','Pass green hills and the central island.'),choice('coast',tower?'Suggest coastal story route':crew?'Recommend coastal route':'Choose coastal route','Explore a different coastal landscape.')];
 case 'weather': return [choice('wait',tower?'Give the crew time':crew?'Suggest a pause':'Wait for clearer skies','Advance time; clouds lift and confidence improves.'),choice('alternate','Choose alternate harbor','Change destination and end at the alternate station.'),choice('proceed',tower?'Continue expedition story':crew?'Confirm story continuation':'Continue story','Advance toward the research station.')];
 case 'arrival': return [choice('finish',tower?'Welcome the expedition':crew?'Confirm delivery':'Complete delivery','Finish the expedition at the station.'),choice('alternate','Visit alternate harbor','Finish at another destination.')];
 default:return [];
 }
}
const clamp=n=>Math.max(0,Math.min(100,n));
export function advance(w,id){
 if(!choices(w).some(c=>c.id===id)) return w;
 let next={...w,minutes:w.minutes+1,turn:w.turn+1,lastChoice:id};
 let text='',speaker=ROLES[w.role].speaker;
 switch(id){
 case 'review':next.minutes+=1;next.confidence=clamp(w.confidence+7);next.holds++;text='Review complete. The scene is unchanged, but the expedition clock has moved forward.';break;
 case 'begin':next.stage='departure';text='The fictional expedition begins. Skyhaven is falling behind us.';break;
 case 'continue':next.stage='crossing';text='The island passage is in view. We have two story routes to choose from.';break;
 case 'island':case 'coast':next.route=id;next.stage='weather';next.weather=id==='coast'?'HAZE':'CLOUDY';text=id==='coast'?'Coastal route selected. The scenery opens toward the ocean; haze is appearing.':'Island route selected. Green hills are ahead and clouds are gathering.';break;
 case 'wait':next.minutes+=3;next.stage='arrival';next.weather='CLEAR';next.confidence=clamp(w.confidence+10);text='Time has passed and the fictional clouds have cleared. The station is in view.';break;
 case 'proceed':next.stage='arrival';next.confidence=clamp(w.confidence-8);text='We have reached the station scene; conditions remain hazy in this story.';break;
 case 'alternate':next.stage='diverted';next.weather='CLEAR';text='The expedition has changed destination. Welcome to the alternate harbor.';speaker='STATION';break;
 case 'finish':next.stage='complete';next.weather='CLEAR';next.confidence=clamp(w.confidence+5);text='Delivery complete. The research team is ready to receive the fictional cargo.';speaker='STATION';break;
 }
 return {...next,history:[...w.history,{speaker:'YOU',text:choices(w).find(c=>c.id===id).label},{speaker,text}]};
}
