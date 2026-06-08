import { useState, useEffect, useCallback } from 'react';
import RaceMap from './components/RaceMap';
import WinProbabilityChart from './components/WinProbabilityChart';
import FeatureBreakdown from './components/FeatureBreakdown';
import Chatbot from './components/Chatbot';
import { api, type RaceState, type WinProb, type Explanation } from './api';
import './theme.css';

function App() {
  const [race, setRace] = useState('Race_1');
  const [timestampIdx, setTimestampIdx] = useState(-1);
  const [raceState, setRaceState] = useState<RaceState | null>(null);
  const [probabilities, setProbabilities] = useState<WinProb[]>([]);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [showDirtyAir, setShowDirtyAir] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [explLoading, setExplLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLoadedTeam, setLastLoadedTeam] = useState<string | null>(null);
  const [lastLoadTime, setLastLoadTime] = useState<number>(0);

  const loadData = useCallback(async (r: string, idx: number) => {
    setLoading(true);
    setError(null);
    try {
      const [state, preds] = await Promise.all([
        api.raceState(r, idx),
        api.predict(r, idx),
      ]);
      setRaceState(state);
      setProbabilities(preds.probabilities);

      const topTeam = preds.probabilities[0]?.team;
      if (topTeam) {
        setSelectedTeam(prev => prev || topTeam);
      }
    } catch (e) {
      setError(String(e));
    }
    setLoading(false);
  }, []);

  const loadExplanation = useCallback(async (team: string, r: string, idx: number) => {
    setExplLoading(true);
    try {
      const exp = await api.explain(r, team, idx);
      setExplanation(exp);
    } catch {
      setExplanation(null);
    }
    setExplLoading(false);
  }, []);

  useEffect(() => {
    loadData(race, timestampIdx);
  }, [race]);

  useEffect(() => {
    // Set initial timestamp when race state is loaded for the first time
    if (raceState && timestampIdx === -1) {
      setTimestampIdx(raceState.timestamp_idx);
    }
  }, [raceState]);

  useEffect(() => {
    if (!selectedTeam) {
      setExplanation(null);
      return;
    }

    const isTeamChanged = selectedTeam !== lastLoadedTeam;
    
    // Load immediately if team changed
    if (isTeamChanged) {
      loadExplanation(selectedTeam, race, timestampIdx);
      setLastLoadedTeam(selectedTeam);
      setLastLoadTime(Date.now());
      return;
    }

    // For same team, set up throttled updates
    const THROTTLE_MS = 5715; // 5.715 seconds
    const now = Date.now();
    const timeSinceLastLoad = now - lastLoadTime;
    const delayUntilNextLoad = Math.max(0, THROTTLE_MS - timeSinceLastLoad);

    const timer = setTimeout(() => {
      loadExplanation(selectedTeam, race, timestampIdx);
      setLastLoadTime(Date.now());
    }, delayUntilNextLoad);

    return () => clearTimeout(timer);
  }, [selectedTeam, race, timestampIdx, lastLoadedTeam, lastLoadTime, loadExplanation]);

  useEffect(() => {
    if (!playing || !raceState) return;
    const interval = setInterval(() => {
      setTimestampIdx(prev => {
        const next = prev + 1;
        if (next >= raceState.total_timestamps) {
          setPlaying(false);
          return prev;
        }
        loadData(race, next);
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [playing, race, raceState, loadData]);

  const changeRace = () => {
    const races = raceState?.available_races || ['Race_1', 'Race_2'];
    const idx = races.indexOf(race);
    const next = races[(idx + 1) % races.length];
    setRace(next);
    setTimestampIdx(-1);
    setSelectedTeam(null);
    setPlaying(false);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const idx = parseInt(e.target.value);
    setTimestampIdx(idx);
    loadData(race, idx);
  };

  if (error) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column', gap: 16 }}>
        <div style={{ color: '#e4002b', fontSize: 18 }}>Backend connection failed</div>
        <div style={{ color: '#6b8299', fontSize: 13, maxWidth: 400, textAlign: 'center' }}>{error}</div>
        <div style={{ color: '#6b8299', fontSize: 12 }}>Start backend: cd app/backend → python -m uvicorn main:app --reload --port 8000</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateRows: '48px 1fr', height: '100vh' }}>
      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 20px', background: '#0d1f3c', borderBottom: '1px solid #1e3a5f',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 3, height: 24, background: '#e4002b' }} />
          <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: 1 }}>SailGP</span>
          <span style={{ color: '#6b8299', fontSize: 13 }}>Race Intelligence Platform</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#00d4ff' }}>{race}</span>
          <button onClick={changeRace} style={btnStyle}>Change Race</button>
          <button onClick={() => setShowDirtyAir(d => !d)} style={{ ...btnStyle, background: showDirtyAir ? '#e4002b33' : 'transparent', borderColor: showDirtyAir ? '#e4002b' : '#1e3a5f' }}>
            Dirty Air
          </button>
          <button onClick={() => setPlaying(p => !p)} style={{ ...btnStyle, background: playing ? '#00c89633' : 'transparent', borderColor: playing ? '#00c896' : '#1e3a5f' }}>
            {playing ? '⏸ Pause' : '▶ Play'}
          </button>
        </div>
      </header>

      {/* Main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', overflow: 'hidden' }}>
        {/* Left: Race Map */}
        <div style={{ display: 'flex', flexDirection: 'column', borderRight: '1px solid #1e3a5f' }}>
          <div style={{ flex: 1, position: 'relative' }}>
            {loading && !raceState ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#6b8299' }}>Loading race data...</div>
            ) : raceState && (
              <RaceMap
                raceState={raceState}
                probabilities={probabilities}
                selectedTeam={selectedTeam}
                onSelectTeam={setSelectedTeam}
                showDirtyAir={showDirtyAir}
              />
            )}
          </div>
          {/* Timeline scrubber */}
          {raceState && (
            <div style={{ padding: '10px 20px', borderTop: '1px solid #1e3a5f', background: '#0d1f3c' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 11, color: '#6b8299', fontFamily: 'monospace', minWidth: 180 }}>
                  {raceState.timestamp?.slice(11, 19)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={raceState.total_timestamps - 1}
                  value={timestampIdx}
                  onChange={handleScrub}
                  style={{ flex: 1, accentColor: '#e4002b' }}
                />
                <span style={{ fontSize: 11, color: '#6b8299' }}>
                  {timestampIdx}/{raceState.total_timestamps}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right panel */}
        <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', overflow: 'hidden' }}>
          <div style={{ borderBottom: '1px solid #1e3a5f', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={panelHeader}>Win Probability</div>
            <div style={{ flex: 1, padding: '8px 0', overflow: 'auto' }}>
              {probabilities.length > 0 && (
                <WinProbabilityChart
                  probabilities={probabilities}
                  selectedTeam={selectedTeam}
                  onSelectTeam={setSelectedTeam}
                />
              )}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={panelHeader}>
              Feature Breakdown {selectedTeam && <span style={{ color: '#e4002b' }}>· {selectedTeam}</span>}
            </div>
            <div style={{ flex: 1, overflow: 'auto' }}>
              <FeatureBreakdown explanation={explanation} loading={explLoading} />
            </div>
          </div>
        </div>
      </div>

      <Chatbot race={race} team={selectedTeam} timestampIdx={timestampIdx} />
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  background: 'transparent',
  border: '1px solid #1e3a5f',
  borderRadius: 4,
  padding: '6px 14px',
  color: '#f0f4f8',
  fontSize: 12,
  cursor: 'pointer',
  fontFamily: 'monospace',
};

const panelHeader: React.CSSProperties = {
  padding: '10px 16px',
  fontSize: 11,
  fontWeight: 600,
  color: '#6b8299',
  textTransform: 'uppercase',
  letterSpacing: 1.5,
  borderBottom: '1px solid #1e3a5f',
  background: '#0d1f3c',
};

export default App;
