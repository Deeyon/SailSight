import { useRef, useEffect, useCallback } from 'react';
import type { RaceState, WinProb } from '../api';

const TEAM_COLORS: Record<string, string> = {
  AUS: '#FFD700', GBR: '#E4002B', USA: '#3B5998', ESP: '#FF6600',
  FRA: '#0055A4', GER: '#000000', ITA: '#009246', BRA: '#009C3B',
  DEN: '#C8102E', CAN: '#FF0000', SUI: '#DA291C', SWE: '#006AA7',
};

interface Props {
  raceState: RaceState;
  probabilities: WinProb[];
  selectedTeam: string | null;
  onSelectTeam: (team: string) => void;
  showDirtyAir: boolean;
}

export default function RaceMap({ raceState, probabilities, selectedTeam, onSelectTeam, showDirtyAir }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const project = useCallback((lat: number, lng: number, bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number }, w: number, h: number, pad: number) => {
    const latRange = bounds.maxLat - bounds.minLat || 0.001;
    const lngRange = bounds.maxLng - bounds.minLng || 0.001;
    const x = pad + ((lng - bounds.minLng) / lngRange) * (w - 2 * pad);
    const y = pad + ((bounds.maxLat - lat) / latRange) * (h - 2 * pad);
    return { x, y };
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !raceState) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;
    const pad = 40;

    ctx.fillStyle = '#0a1628';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = '#1e3a5f33';
    ctx.lineWidth = 1;
    for (let i = 0; i < 20; i++) {
      const x = (w / 20) * i;
      const y = (h / 20) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const allLats = raceState.boats.map(b => b.lat);
    const allLngs = raceState.boats.map(b => b.lng);
    raceState.course.marks.forEach(m => { allLats.push(m.lat); allLngs.push(m.lng); });
    raceState.course.boundary.forEach(b => { allLats.push(b.lat); allLngs.push(b.lng); });

    const bounds = {
      minLat: Math.min(...allLats) - 0.001,
      maxLat: Math.max(...allLats) + 0.001,
      minLng: Math.min(...allLngs) - 0.001,
      maxLng: Math.max(...allLngs) + 0.001,
    };

    // Boundary
    if (raceState.course.boundary.length > 2) {
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      raceState.course.boundary.forEach((pt, i) => {
        const { x, y } = project(pt.lat, pt.lng, bounds, w, h, pad);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Course marks
    raceState.course.marks.forEach(mark => {
      const { x, y } = project(mark.lat, mark.lng, bounds, w, h, pad);
      ctx.fillStyle = '#00d4ff44';
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#00d4ff';
      ctx.font = '9px monospace';
      ctx.fillText(mark.name, x + 8, y + 3);
    });

    // Wind arrow (top-right)
    const windDir = raceState.wind.direction;
    const arrowX = w - 60;
    const arrowY = 50;
    const rad = ((windDir + 180) * Math.PI) / 180;
    ctx.strokeStyle = '#6b8299';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(arrowX, arrowY);
    ctx.lineTo(arrowX + Math.sin(rad) * 30, arrowY - Math.cos(rad) * 30);
    ctx.stroke();
    ctx.fillStyle = '#6b8299';
    ctx.font = '10px monospace';
    ctx.fillText(`WIND ${windDir.toFixed(0)}°`, arrowX - 20, arrowY + 20);
    ctx.fillText(`${raceState.wind.speed?.toFixed?.(0) || '—'} km/h`, arrowX - 10, arrowY + 32);

    const dirtyMap = Object.fromEntries(probabilities.map(p => [p.team, p]));

    // Trails and boats
    raceState.boats.forEach(boat => {
      const color = TEAM_COLORS[boat.team] || '#ffffff';
      const isSelected = boat.team === selectedTeam;

      // Trail
      if (boat.trail.length > 1) {
        ctx.strokeStyle = color + '44';
        ctx.lineWidth = 1;
        ctx.beginPath();
        boat.trail.forEach((pt, i) => {
          const { x, y } = project(pt.lat, pt.lng, bounds, w, h, pad);
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      const { x, y } = project(boat.lat, boat.lng, bounds, w, h, pad);

      // Dirty air overlay
      if (showDirtyAir) {
        const dirty = dirtyMap[boat.team];
        if (dirty && dirty.dirty_air_score > 0.1) {
          const radius = 15 + dirty.dirty_air_score * 40;
          const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
          grad.addColorStop(0, 'rgba(228, 0, 43, 0.35)');
          grad.addColorStop(1, 'rgba(228, 0, 43, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Boat dot
      ctx.fillStyle = color;
      ctx.strokeStyle = isSelected ? '#ffffff' : color;
      ctx.lineWidth = isSelected ? 2.5 : 1;
      ctx.beginPath();
      ctx.arc(x, y, isSelected ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Heading indicator
      const hRad = (boat.heading * Math.PI) / 180;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(hRad) * 14, y - Math.cos(hRad) * 14);
      ctx.stroke();

      ctx.fillStyle = '#f0f4f8';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(boat.team, x + 10, y - 8);
    });
  }, [raceState, probabilities, selectedTeam, showDirtyAir, project]);

  useEffect(() => {
    draw();
    const handleResize = () => draw();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [draw]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const allLats = raceState.boats.map(b => b.lat);
    const allLngs = raceState.boats.map(b => b.lng);
    const bounds = {
      minLat: Math.min(...allLats) - 0.001,
      maxLat: Math.max(...allLats) + 0.001,
      minLng: Math.min(...allLngs) - 0.001,
      maxLng: Math.max(...allLngs) + 0.001,
    };
    const pad = 40;

    for (const boat of raceState.boats) {
      const { x, y } = project(boat.lat, boat.lng, bounds, rect.width, rect.height, pad);
      if (Math.hypot(mx - x, my - y) < 12) {
        onSelectTeam(boat.team);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{ width: '100%', height: '100%', cursor: 'crosshair', display: 'block' }}
    />
  );
}
