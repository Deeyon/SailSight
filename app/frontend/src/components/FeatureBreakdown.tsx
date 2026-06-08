import type { Explanation } from '../api';

interface Props {
  explanation: Explanation | null;
  loading: boolean;
}

export default function FeatureBreakdown({ explanation, loading }: Props) {
  if (!explanation) {
    return <div style={{ padding: 20, color: '#6b8299' }}>Select a team to see feature breakdown</div>;
  }

  const maxContrib = Math.max(...explanation.contributions.map(c => Math.abs(c.contribution)), 0.001);

  return (
    <div style={{ padding: '12px 16px', overflow: 'auto', height: '100%', position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ fontSize: 13, color: '#00d4ff', marginBottom: 0, fontFamily: 'monospace' }}>
          {explanation.explanation.summary}
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {loading && (
            <div style={{
              width: 16,
              height: 16,
              border: '2px solid rgba(0, 212, 255, 0.2)',
              borderTop: '2px solid #00d4ff',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
            }} />
          )}
          <span style={{ fontSize: 10, color: '#6b8299', textTransform: 'uppercase', letterSpacing: 0.5 }}>Updates every 5s</span>
        </div>
      </div>
      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      {explanation.dirty_air.score > 0.1 && (
        <div style={{
          background: 'rgba(228,0,43,0.15)', border: '1px solid #e4002b44',
          borderRadius: 4, padding: '8px 12px', marginBottom: 12, fontSize: 12,
        }}>
          Dirty air: {explanation.dirty_air.score.toFixed(2)}
          {explanation.dirty_air.source && ` from ${explanation.dirty_air.source}`}
          {' '}({explanation.dirty_air.nearest_distance_m}m)
        </div>
      )}

      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 11, color: '#e4002b', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>Negatives</div>
        {explanation.explanation.negatives.map((t, i) => (
          <div key={i} style={{ fontSize: 12, color: '#f0f4f8', padding: '3px 0', borderLeft: '2px solid #e4002b', paddingLeft: 8, marginBottom: 4 }}>
            − {t}
          </div>
        ))}
      </div>

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: '#00c896', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>Positives</div>
        {explanation.explanation.positives.map((t, i) => (
          <div key={i} style={{ fontSize: 12, color: '#f0f4f8', padding: '3px 0', borderLeft: '2px solid #00c896', paddingLeft: 8, marginBottom: 4 }}>
            + {t}
          </div>
        ))}
      </div>

      <div style={{ fontSize: 11, color: '#6b8299', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>
        Feature Contributions (SHAP-style)
      </div>
      {explanation.contributions.slice(0, 8).map(c => (
        <div key={c.feature} style={{ marginBottom: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 2 }}>
            <span style={{ color: '#f0f4f8' }}>{c.label}</span>
            <span style={{ color: c.contribution >= 0 ? '#00c896' : '#e4002b', fontFamily: 'monospace' }}>
              {c.contribution >= 0 ? '+' : ''}{c.contribution.toFixed(3)}
            </span>
          </div>
          <div style={{ height: 4, background: '#1e3a5f', borderRadius: 2 }}>
            <div style={{
              height: '100%',
              width: `${(Math.abs(c.contribution) / maxContrib) * 100}%`,
              background: c.contribution >= 0 ? '#00c896' : '#e4002b',
              borderRadius: 2,
              marginLeft: c.contribution < 0 ? 0 : 0,
            }} />
          </div>
        </div>
      ))}
    </div>
  );
}
