import { useState } from 'react';
import type { WinProb } from '../api';

const TEAM_COLORS: Record<string, string> = {
  AUS: '#FFD700', GBR: '#E4002B', USA: '#3B5998', ESP: '#FF6600',
  FRA: '#0055A4', GER: '#888888', ITA: '#009246', BRA: '#009C3B',
  DEN: '#C8102E', CAN: '#FF0000', SUI: '#DA291C', SWE: '#006AA7',
};

const RANK_COLORS: Record<number, string> = {
  1: '#FFD700',
  2: '#C0C0C0',
  3: '#CD7F32',
};

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

interface Props {
  probabilities: WinProb[];
  selectedTeam: string | null;
  onSelectTeam: (team: string | null) => void;
}

export default function WinProbabilityChart({ probabilities, selectedTeam, onSelectTeam }: Props) {
  const [hoveredTeam, setHoveredTeam] = useState<string | null>(null);

  const handleRowClick = (team: string) => {
    if (selectedTeam === team) {
      onSelectTeam(null); // Deselect
    } else {
      onSelectTeam(team); // Select
    }
  };

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 8 }}>
        {probabilities.map((p, index) => {
          const prob = +(p.win_probability * 100).toFixed(1);
          const isHovered = hoveredTeam === p.team;
          const rank = index + 1;
          const rankColor = RANK_COLORS[rank] ?? '#6b8299';

          return (
            <div
              key={p.team}
              onClick={() => handleRowClick(p.team)}
              onMouseEnter={() => setHoveredTeam(p.team)}
              onMouseLeave={() => setHoveredTeam(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 12px',
                marginBottom: 4,
                borderRadius: 4,
                cursor: 'pointer',
                backgroundColor: isHovered ? 'rgba(0, 212, 255, 0.1)' : selectedTeam === p.team ? 'rgba(0, 212, 255, 0.05)' : 'transparent',
                transition: 'background-color 0.2s ease',
              }}
            >
              {/* Rank badge */}
              <div style={{ width: 32, minWidth: 32, textAlign: 'center' }}>
                <span
                  style={{
                    color: rankColor,
                    fontWeight: 700,
                    fontSize: 11,
                    fontFamily: 'monospace',
                  }}
                >
                  {ordinal(rank)}
                </span>
              </div>

              {/* Team label */}
              <div style={{ width: 40, minWidth: 40 }}>
                <span
                  style={{
                    color: isHovered ? '#ffffff' : TEAM_COLORS[p.team] || '#00d4ff',
                    fontWeight: 'bold',
                    fontSize: 12,
                    fontFamily: 'monospace',
                    transition: 'color 0.2s ease',
                  }}
                >
                  {p.team}
                </span>
              </div>

              {/* Progress bar */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', height: 24 }}>
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    backgroundColor: 'rgba(107, 130, 153, 0.2)',
                    borderRadius: 3,
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${prob}%`,
                      backgroundColor: TEAM_COLORS[p.team] || '#00d4ff',
                      borderRadius: 3,
                      opacity: selectedTeam && selectedTeam !== p.team ? 0.4 : 1,
                      transition: 'width 0.3s ease, opacity 0.2s ease',
                    }}
                  />
                  {selectedTeam === p.team && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        border: '2px solid #ffffff',
                        borderRadius: 3,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Probability percentage */}
              <div style={{ width: 50, textAlign: 'right' }}>
                <span
                  style={{
                    color: isHovered ? '#ffffff' : '#6b8299',
                    fontSize: 11,
                    transition: 'color 0.2s ease',
                  }}
                >
                  {prob}%
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Top 3 summary */}
      <div style={{ display: 'flex', gap: 16, padding: '8px 12px', fontSize: 11, color: '#6b8299', borderTop: '1px solid rgba(107, 130, 153, 0.2)' }}>
        {probabilities.slice(0, 3).map(p => (
          <span key={p.team}>
            <strong style={{ color: TEAM_COLORS[p.team] }}>{p.team}</strong> P{p.rank} · {(p.win_probability * 100).toFixed(1)}%
          </span>
        ))}
      </div>
    </div>
  );
}
