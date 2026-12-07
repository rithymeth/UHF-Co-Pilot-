import { useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import DynamicSimulator from './components/DynamicSimulator';
import './index.css';

const ExternalRadio = lazy(() => import('./App'));

function Root() {
  const [external,setExternal]=useState(false);
  return <>
    <nav aria-label="Simulator mode" style={{display:'flex',alignItems:'center',gap:12,padding:'10px 14px',background:'#101e28',borderBottom:'1px solid #34585e',color:'#d0e7e8',flexWrap:'wrap'}}>
      <button type="button" onClick={()=>setExternal(false)} aria-pressed={!external} style={{background:!external?'#77e9c6':'#192b34',color:!external?'#102a25':'#d0e7e8',padding:'8px 14px',fontWeight:800,fontSize:12,borderRadius:4}}>GEMINI SIMULATOR</button>
      <a href="/simulator/" style={{color:'#d0e7e8',padding:'8px 14px',fontSize:12}}>GRAPHICAL SIMULATOR</a>
      <button type="button" onClick={()=>setExternal(true)} aria-pressed={external} style={{color:'#d0e7e8',padding:'8px 14px',fontSize:12}}>EXTERNAL RADIO</button>
      <span style={{fontSize:10,marginLeft:'auto',color:'#9ab0bd'}}>AI DIRECTOR · V3</span>
    </nav>
    {external?<Suspense fallback={<p>Loading external radio…</p>}><ExternalRadio/></Suspense>:<DynamicSimulator onLegacy={()=>setExternal(true)}/>}
  </>;
}
createRoot(document.getElementById('root')!).render(<Root/>);
