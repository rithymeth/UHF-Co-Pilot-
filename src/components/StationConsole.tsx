import { getChannel, getStation, PHASES, STATIONS, type StationContext, type StationId, type PhaseId } from '../data/playerStations';

interface Props { context: StationContext; connected: boolean; freshFrame: boolean; onSceneCheck: () => void; onChange: (context: StationContext) => void; }
export function StationConsole({ context, connected, freshFrame, onSceneCheck, onChange }: Props) {
  const station = getStation(context.stationId);
  const channel = getChannel(context);
  return (
    <section className="station-console" aria-label="Simulator station and communications">
      <div className="station-ident">
        <div className="station-eyebrow"><span className="station-light" data-on={connected} /> SIMULATOR ONLY · {connected ? 'LINK ACTIVE' : 'LINK STANDBY'}</div>
        <h2>{station.panel}</h2>
        <div className="station-subtitle">{station.display} · {station.name}</div>
      </div>
      <div className="station-controls">
        <label htmlFor="player-station">YOUR ROLE · PLAYER STATION</label>
        <select id="player-station" value={context.stationId} onChange={e=>onChange({stationId:e.target.value as StationId,phaseId:'auto',channelId:'auto'})}>
          {STATIONS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label htmlFor="scenario-phase">SCENARIO PHASE</label>
        <select id="scenario-phase" value={context.phaseId} onChange={e=>onChange({...context,phaseId:e.target.value as PhaseId})}>
          {PHASES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>
      <div className="station-network">
        <div className="station-label">VIRTUAL RADIO / INTERCOM</div>
        <div className="station-channel-grid" role="group" aria-label="Active simulation channel">
          {station.channels.map(ch=><button type="button" key={ch.id} aria-pressed={ch.id===channel.id} onClick={()=>onChange({...context,channelId:ch.id})}>{ch.label}</button>)}
        </div>
        <div className="station-actors"><span>LISTENING FOR</span> {channel.actors.join(' / ')}</div>
      </div>
      <div className="station-monitor">
        <div className="station-label">CONTEXT MONITOR</div>
        {station.scan.map(item=><div key={item} className="station-monitor-row"><i aria-hidden="true"/> {item}</div>)}
        <div className="station-feed-status" data-fresh={freshFrame} role="status">{freshFrame ? 'LIVE FRAME · accepted by backend' : 'NO FRESH GAME FRAME'}</div>
        <button className="station-scene-check" type="button" disabled={!connected || !freshFrame} onClick={onSceneCheck}>ASK CURRENT SCENE</button>
        <small>Share only your simulator window. Scene Watch enables periodic status requests.</small>
      </div>
    </section>
  );
}
