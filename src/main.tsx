import { useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import DynamicSimulator from './components/DynamicSimulator';
import './index.css';
const LegacyRadio = lazy(() => import('./App'));
function Root() {
  const [legacy,setLegacy]=useState(false);
  return legacy?<Suspense fallback={<p>Loading radio…</p>}><button className="fixed bottom-3 right-3 z-50 bg-cyan-400 text-black px-3 py-2 text-xs font-bold" onClick={()=>setLegacy(false)}>BACK TO GEMINI SIM</button><LegacyRadio/></Suspense>:<DynamicSimulator onLegacy={()=>setLegacy(true)}/>;
}
createRoot(document.getElementById('root')!).render(<Root/>);
