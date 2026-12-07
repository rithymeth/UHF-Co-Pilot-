import { useEffect, useRef, useState } from 'react';
import { PLAYER_ROLES, roleInfo, type PlayerRole, type SimEnvelope } from '../data/dynamicSimulation';

export default function DynamicSimulator({ onLegacy }: { onLegacy:()=>void }) {
  const [role,setRole]=useState<PlayerRole>('pilot');
  const [access,setAccess]=useState('');
  const [sim,setSim]=useState<SimEnvelope|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [text,setText]=useState('');
  const [voice,setVoice]=useState(false);
  const [history,setHistory]=useState<{turn:number;speaker:string;text:string}[]>([]);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>{request.current?.abort();if(typeof speechSynthesis!=='undefined')speechSynthesis.cancel()},[]);
  const profile=roleInfo(role);
  async function run(body:Record<string,unknown>) {
    if(request.current)return;
    const ctl=new AbortController(); request.current=ctl;
    setBusy(true);setError('');
    const timer=window.setTimeout(()=>ctl.abort(),45_000);
    try{
      const response=await fetch('/api/simulation',{method:'POST',headers:{'Content-Type':'application/json','x-sim-access':access},body:JSON.stringify(body),signal:ctl.signal});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'Simulation request failed.');
      const next=data as SimEnvelope;
      if(!next.state||!next.token||next.role!==role)throw new Error('Invalid server response.');
      setSim(next);
      const lines=next.state.radio.map(r=>({turn:next.turn,...r}));
      setHistory(old=>[...(body.mode==='start'?[]:old),...lines].slice(-100));
      setText('');
      if(voice&&typeof speechSynthesis!=='undefined'){
        speechSynthesis.cancel();
        for(const line of lines){const speech=new SpeechSynthesisUtterance(line.speaker+'. '+line.text);speech.rate=1.05;speechSynthesis.speak(speech)}
      }
    }catch(e){setError(e instanceof Error&&e.name==='AbortError'?'Request timed out. Please retry.':e instanceof Error?e.message:'Request failed.')}
    finally{window.clearTimeout(timer);if(request.current===ctl)request.current=null;setBusy(false)}
  }
  function reset(){if(busy)return;setSim(null);setHistory([]);setError('');setText('');if(typeof speechSynthesis!=='undefined')speechSynthesis.cancel()}
  const state=sim?.state;
  return <div className="min-h-screen bg-[#080e14] text-[#d6e3ed] font-mono p-4 md:p-7">
    <header className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-4 border-b border-slate-700 pb-4">
      <div><div className="text-xs tracking-[.28em] text-cyan-400">UHF / GEMINI DIRECTOR</div><h1 className="text-xl md:text-3xl font-bold tracking-wide mt-2">INFINITE SIMULATOR</h1><p className="text-xs text-slate-400 mt-1">Fictional interactive radio drama · not flight training</p></div>
      <div className="flex flex-wrap gap-2"><button className="border border-slate-600 px-3 py-2 text-xs" onClick={()=>{setVoice(!voice);if(voice&&typeof speechSynthesis!=='undefined')speechSynthesis.cancel()}} aria-pressed={voice}>LOCAL VOICE {voice?'ON':'OFF'}</button><button className="border border-slate-600 px-3 py-2 text-xs" disabled={busy} onClick={onLegacy}>LEGACY RADIO</button></div>
    </header>
    <main className="max-w-7xl mx-auto space-y-5 pt-5">
      {!sim?<section className="border border-slate-700 bg-[#101923] p-5 md:p-7">
        <p className="text-xs tracking-widest text-cyan-400 mb-3">01 / SELECT YOUR STATION</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PLAYER_ROLES.map(r=><button key={r.id} disabled={busy} aria-pressed={role===r.id} onClick={()=>setRole(r.id)} className={'text-left border p-4 min-h-32 '+(role===r.id?'border-cyan-400 bg-cyan-950':'border-slate-700 bg-[#0b131c]')}><span className="text-3xl text-cyan-400">{r.icon}</span><strong className="block mt-2">{r.name}</strong><span className="block text-xs text-slate-400 mt-2">{r.description}</span></button>)}
        </div>
        <div className="mt-6 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-400 flex flex-col gap-2">SIMULATION ACCESS CODE<input type="password" autoComplete="off" value={access} disabled={busy} onChange={e=>setAccess(e.target.value)} className="bg-[#080e14] border border-slate-600 p-3 text-slate-100" placeholder="Access code"/></label>
          <button disabled={busy||!access.trim()} onClick={()=>void run({mode:'start',role})} className="bg-cyan-400 text-slate-950 font-bold py-3 px-6 disabled:opacity-40">{busy?'GEMINI GENERATING…':'START NEW SIMULATION'}</button>
        </div><p className="text-xs text-slate-400 mt-4">No mission selection. Gemini invents each episode. The access code is separate from your Gemini API key.</p>
      </section>:<>
        <section className="grid md:grid-cols-[1fr_auto] gap-4 items-center border border-slate-700 bg-[#101923] p-5"><div><div className="text-xs text-cyan-400 tracking-widest">{profile.title} / TURN {sim.turn+1}</div><h2 className="text-2xl font-bold mt-2">{state?.title}</h2><p className="text-sm text-slate-400 mt-1">{state?.location} · {state?.phase}</p></div><button disabled={busy} onClick={reset} className="border border-cyan-700 text-cyan-300 px-4 py-3 text-xs">NEW SESSION</button></section>
        <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4">
          <section className="border border-slate-700 bg-[#101923] p-5"><div className="text-xs tracking-widest text-cyan-400">LIVE FICTIONAL SCENE</div><p className="mt-4 text-lg leading-relaxed">{state?.situation}</p><div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-5">{state?.indicators.map((x,i)=><div key={i} className="border border-slate-700 p-3 bg-[#080e14]"><div className="text-xs text-slate-400">{x.label}</div><div className="text-sm text-cyan-300 mt-2 break-words">{x.value}</div></div>)}</div><div className="mt-6 text-xs tracking-widest text-cyan-400">AVAILABLE ACTIONS</div><div className="grid sm:grid-cols-2 gap-2 mt-3">{state?.choices.map(c=><button key={c.id} disabled={busy||state.ended} onClick={()=>void run({mode:'turn',token:sim.token,actionId:c.id})} className="text-left border border-cyan-800 bg-cyan-950/30 px-4 py-3 hover:bg-cyan-950 disabled:opacity-40">{c.label}</button>)}</div>{!state?.ended&&<button disabled={busy} onClick={()=>void run({mode:'turn',token:sim.token,actionId:'continue'})} className="mt-3 text-sm text-cyan-300 underline disabled:opacity-40">Let the scene progress</button>}{state?.ended&&<p className="mt-4 text-cyan-300">Episode complete. Start a new session to generate another.</p>}</section>
          <section className="border border-slate-700 bg-[#101923] p-5 flex flex-col"><div className="text-xs text-cyan-400 tracking-widest">RADIO NETWORK</div><div className="flex flex-wrap gap-2 mt-3">{state?.cast.map(c=><div key={c.name} className="border border-slate-700 px-3 py-2"><strong className="text-xs">{c.name}</strong><p className="text-xs text-slate-400">{c.role}</p></div>)}</div><div aria-live="polite" role="log" className="mt-4 min-h-40 max-h-96 overflow-y-auto space-y-3">{history.map((line,i)=><div key={i} className="border-l-2 border-cyan-700 pl-3"><div className="text-xs text-cyan-400">{line.speaker} · {line.turn+1}</div><div className="text-sm mt-1">{line.text}</div></div>)}</div><form className="flex gap-2 mt-auto pt-4" onSubmit={e=>{e.preventDefault();if(text.trim())void run({mode:'turn',token:sim.token,text})}}><input aria-label="Your radio message" maxLength={400} value={text} onChange={e=>setText(e.target.value)} disabled={busy||state?.ended} placeholder="Your reply…" className="min-w-0 flex-1 p-3 text-sm bg-[#080e14] border border-slate-600"/><button disabled={busy||state?.ended||!text.trim()} className="px-4 bg-cyan-400 text-black font-bold disabled:opacity-40">TX</button></form></section>
        </div>
        <p className="text-xs text-slate-500">Director: {sim.model} · Session {sim.sessionId.slice(0,8)} · Fictional state, not real telemetry. Local voice uses browser text-to-speech.</p>
      </>}
      {busy&&<p role="status" className="text-sm text-cyan-300 animate-pulse">Gemini is generating the next situation…</p>}
      {error&&<div role="alert" className="border border-red-700 bg-red-950/30 text-red-200 p-4 text-sm">{error}</div>}
    </main>
  </div>
}
