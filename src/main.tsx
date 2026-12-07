import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <>
    <nav aria-label="Simulator mode" style={{display:'flex',alignItems:'center',gap:12,padding:'10px 14px',background:'#101e28',borderBottom:'1px solid #34585e',color:'#d0e7e8',flexWrap:'wrap'}}>
      <a href="/simulator/" style={{background:'#77e9c6',color:'#102a25',padding:'8px 14px',fontWeight:800,fontSize:12,borderRadius:4,textDecoration:'none'}}>PLAY BUILT-IN SIMULATOR ↗</a>
      <span style={{fontSize:11}}>Play your own changing fictional world · no screen capture needed.</span>
      <span style={{fontSize:10,marginLeft:'auto',color:'#9ab0bd'}}>EXTERNAL RADIO MODE</span>
    </nav>
    <App />
  </>
);
