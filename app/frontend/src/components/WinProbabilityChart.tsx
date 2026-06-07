import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import type { WinProb } from '../api';

const TEAM_COLORS: Record<string, string> = {
  AUS: '#FFD700', GBR: '#E4002B', USA: '#3B5998', ESP: '#FF6600',
  FRA: '#0055A4', GER: '#888888', ITA: '#009246', BRA: '#009C3B',
  DEN: '#C8102E', CAN: '#FF0000', SUI: '#DA291C', SWE: '#006AA7',
};

interface Props {
  probabilities: WinProb[];
  selectedTeam: string | null;
  onSelectTeam: (team: string) => void;
}

export default function WinProbabilityChart({ probabilities, selectedTeam, onSelectTeam }: Props) {
  const data = probabilities.map(p => ({
    team: p.team,
    prob: +(p.win_probability * 100).toFixed(1),
    rank: p.rank,
  }));

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <ResponsiveContainer width="100%" height="85%">
        <BarChart data={data} layout="vertical" margin={{ left: 10, right: 30, top: 5, bottom: 5 }}>
          <XAxis type="number" domain={[0, 100]} tick={{ fill: '#6b8299', fontSize: 11 }} unit="%" />
          <YAxis type="category" dataKey="team" tick={{ fill: '#f0f4f8', fontSize: 12, fontFamily: 'monospace' }} width={40} />
          <Tooltip
            contentStyle={{ background: '#111d35', border: '1px solid #1e3a5f', borderRadius: 4 }}
            labelStyle={{ color: '#f0f4f8' }}
            formatter={(v) => [`${v}%`, 'Win Prob']}
          />
          <Bar
            dataKey="prob"
            radius={[0, 3, 3, 0]}
            style={{ cursor: 'pointer' }}
            onClick={(_data, index) => { if (typeof index === 'number' && data[index]) onSelectTeam(data[index].team); }}
          >
            {data.map((entry) => (
              <Cell
                key={entry.team}
                fill={TEAM_COLORS[entry.team] || '#00d4ff'}
                opacity={selectedTeam && selectedTeam !== entry.team ? 0.4 : 1}
                stroke={selectedTeam === entry.team ? '#ffffff' : 'none'}
                strokeWidth={selectedTeam === entry.team ? 2 : 0}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 16, padding: '8px 12px', fontSize: 11, color: '#6b8299' }}>
        {probabilities.slice(0, 3).map(p => (
          <span key={p.team}>
            <strong style={{ color: TEAM_COLORS[p.team] }}>{p.team}</strong> P{ p.rank} · {(p.win_probability * 100).toFixed(1)}%
          </span>
        ))}
      </div>
    </div>
  );
}
