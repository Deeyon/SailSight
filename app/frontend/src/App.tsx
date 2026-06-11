import { useState, useEffect, useCallback, useRef } from 'react';
import RaceMap from './components/RaceMap';
import WinProbabilityChart from './components/WinProbabilityChart';
import FeatureBreakdown from './components/FeatureBreakdown';
import Chatbot from './components/Chatbot';
import { api, type RaceState, type WinProb, type Explanation } from './api';
import './theme.css';
import sailsightLogo from './assets/sailsightlogo.png';

type PlaybackFrame = {
  raceState: RaceState;
  probabilities: WinProb[];
};

const formatRaceLabel = (raceName: string) => raceName.replace('_', ' ');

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
  const frameCache = useRef<Record<string, Map<number, PlaybackFrame>>>({});
  const pendingFrames = useRef<Record<string, Promise<PlaybackFrame>>>({});
  const explanationAbortRef = useRef<AbortController | null>(null);
  const explanationTimerRef = useRef<number | null>(null);
  const latestTimestampRef = useRef(timestampIdx);

  const cacheFrame = useCallback((r: string, idx: number, frame: PlaybackFrame) => {
    if (!frameCache.current[r]) {
      frameCache.current[r] = new Map();
    }
    frameCache.current[r].set(idx, frame);
  }, []);

  const getCachedFrame = useCallback((r: string, idx: number) => {
    return frameCache.current[r]?.get(idx) ?? null;
  }, []);

  const fetchFrame = useCallback(async (r: string, idx: number): Promise<PlaybackFrame> => {
    const cached = getCachedFrame(r, idx);
    if (cached) {
      return cached;
    }

    const key = `${r}:${idx}`;
    const pending = pendingFrames.current[key];
    if (pending) {
      return pending;
    }

    const request = Promise.all([api.raceState(r, idx), api.predict(r, idx)])
      .then(([state, preds]) => {
        const frame = { raceState: state, probabilities: preds.probabilities };
        cacheFrame(r, idx, frame);
        delete pendingFrames.current[key];
        return frame;
      })
      .catch((error) => {
        delete pendingFrames.current[key];
        throw error;
      });

    pendingFrames.current[key] = request;
    return request;
  }, [cacheFrame, getCachedFrame]);

  const applyFrame = useCallback((frame: PlaybackFrame) => {
    setRaceState(frame.raceState);
    setProbabilities(frame.probabilities);

    const topTeam = frame.probabilities[0]?.team;
    if (topTeam) {
      setSelectedTeam(prev => prev || topTeam);
    }
  }, []);

  const loadData = useCallback(async (r: string, idx: number) => {
    setLoading(true);
    setError(null);
    try {
      const frame = await fetchFrame(r, idx);
      applyFrame(frame);
    } catch (e) {
      setError(String(e));
    }
    setLoading(false);
  }, [applyFrame, fetchFrame]);

  const loadExplanation = useCallback(async (team: string, r: string, idx: number) => {
    try {
      const exp = await api.explain(r, team, idx, { signal: explanationAbortRef.current?.signal });
      setExplanation(exp);
    } catch (error) {
      if ((error as { name?: string }).name === 'AbortError') {
        return;
      }
      setExplanation(null);
    }
  }, []);

  useEffect(() => {
    latestTimestampRef.current = timestampIdx;
  }, [timestampIdx]);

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
      explanationAbortRef.current?.abort();
      explanationAbortRef.current = null;
      if (explanationTimerRef.current !== null) {
        clearTimeout(explanationTimerRef.current);
        explanationTimerRef.current = null;
      }
      return;
    }

    const refreshMs = 5100;
    let cancelled = false;

    const run = async () => {
      if (cancelled) return;

      explanationAbortRef.current?.abort();
      const controller = new AbortController();
      explanationAbortRef.current = controller;
      setExplLoading(true);

      try {
        const exp = await api.explain(race, selectedTeam, latestTimestampRef.current, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setExplanation(exp);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setExplanation(null);
        }
      } finally {
        if (!controller.signal.aborted && !cancelled) {
          setExplLoading(false);
        }
      }

      if (cancelled) return;

      explanationTimerRef.current = window.setTimeout(run, refreshMs);
    };

    void run();

    return () => {
      cancelled = true;
      if (explanationTimerRef.current !== null) {
        clearTimeout(explanationTimerRef.current);
        explanationTimerRef.current = null;
      }
      explanationAbortRef.current?.abort();
    };
  }, [selectedTeam, race]);

  useEffect(() => {
    if (!raceState) return;

    let cancelled = false;
    const total = raceState.total_timestamps;
    if (total <= 1) return;

    const currentIdx = timestampIdx >= 0 ? timestampIdx : raceState.timestamp_idx;
    const lookAhead = Math.min(6, total - 1);
    const prefetchBatch = async (indexes: number[]) => {
      await Promise.all(indexes.map(index => fetchFrame(race, index).catch(() => null)));
    };

    const runPrefetch = async () => {
      const immediate: number[] = [];
      for (let offset = 1; offset <= lookAhead; offset++) {
        immediate.push((currentIdx + offset) % total);
      }
      await prefetchBatch(immediate);
      if (cancelled) return;

      const remaining: number[] = [];
      for (let offset = lookAhead + 1; offset < total; offset++) {
        remaining.push((currentIdx + offset) % total);
      }

      const batchSize = 4;
      for (let i = 0; i < remaining.length; i += batchSize) {
        if (cancelled) return;
        await prefetchBatch(remaining.slice(i, i + batchSize));
      }
    };

    void runPrefetch();

    return () => {
      cancelled = true;
    };
  }, [race, raceState, timestampIdx, fetchFrame]);

  useEffect(() => {
    if (!playing || !raceState) return;
    const interval = setInterval(() => {
      setTimestampIdx(prev => {
        const next = prev + 1;
        if (next >= raceState.total_timestamps) {
          setPlaying(false);
          return prev;
        }
        const cachedFrame = getCachedFrame(race, next);
        if (cachedFrame) {
          applyFrame(cachedFrame);
        } else {
          void loadData(race, next);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [playing, race, raceState, loadData, applyFrame, getCachedFrame]);

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const idx = parseInt(e.target.value);
    setTimestampIdx(idx);
    loadData(race, idx);
  };

  const handleRaceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextRace = e.target.value;
    if (nextRace === race) return;
    setRace(nextRace);
    setTimestampIdx(-1);
    setSelectedTeam(null);
    setPlaying(false);
  };

  const stepTimestamp = (delta: number) => {
    if (!raceState) return;

    setPlaying(false);
    const currentIdx = timestampIdx >= 0 ? timestampIdx : raceState.timestamp_idx;
    const nextIdx = Math.max(0, Math.min(currentIdx + delta, raceState.total_timestamps - 1));
    setTimestampIdx(nextIdx);
    void loadData(race, nextIdx);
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
          <img
            src={sailsightLogo}
            alt="SailSight Logo"
            style={{
              width: 32,
              height: 32,
              objectFit: 'contain',
            }}
          />

          <div style={{ width: 3, height: 24, background: '#e4002b' }} />

          <span
            style={{
              fontWeight: 700,
              fontSize: 15,
              letterSpacing: 1,
            }}
          >
            SailSight
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#6b8299', fontSize: 11, fontFamily: 'monospace' }}>
            Current Race:
            <select value={race} onChange={handleRaceChange} style={selectStyle} className="race-select" aria-label="Select race">
              {(raceState?.available_races ?? ['Race_1', 'Race_2', 'Race_3']).map((raceName) => (
                <option key={raceName} value={raceName}>
                  {formatRaceLabel(raceName)}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => setShowDirtyAir(d => !d)} style={{ ...btnStyle, background: showDirtyAir ? '#e4002b33' : 'transparent', borderColor: showDirtyAir ? '#e4002b' : '#1e3a5f' }}>
            Dirty Air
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button onClick={() => stepTimestamp(-1)} style={transportButtonStyle} aria-label="Reverse one frame" title="Reverse">
                    ⏪
                  </button>
                  <button
                    onClick={() => setPlaying(p => !p)}
                    style={{
                      ...transportButtonStyle,
                      background: playing ? '#00c89622' : 'rgba(255, 255, 255, 0.03)',
                      borderColor: playing ? '#00c896' : '#1e3a5f',
                      transform: playing ? 'scale(1.05)' : 'scale(1)',
                    }}
                    aria-label={playing ? 'Pause' : 'Play'}
                    title={playing ? 'Pause' : 'Play'}
                  >
                    {playing ? '⏸' : '▶'}
                  </button>
                  <button onClick={() => stepTimestamp(1)} style={transportButtonStyle} aria-label="Forward one frame" title="Forward">
                    ⏩
                  </button>
                </div>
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

const transportButtonStyle: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: 999,
  border: '1px solid #1e3a5f',
  background: 'rgba(255, 255, 255, 0.03)',
  color: '#f0f4f8',
  fontSize: 13,
  lineHeight: '1',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
};

const selectStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid #1e3a5f',
  borderRadius: 4,
  color: '#111827',
  fontSize: 12,
  fontFamily: 'monospace',
  padding: '6px 10px',
  cursor: 'pointer',
};

export default App;
