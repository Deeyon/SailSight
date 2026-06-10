// In dev, use Vite proxy (same origin). In prod, set VITE_API_URL to your deployed backend.
const API_BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? '' : 'http://localhost:8000');

async function post<T>(path: string, body: object, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  console.log(`[API] ${path}`, { url, body });
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...init,
    });
    
    console.log(`[API] ${path} response:`, { status: res.status, ok: res.ok });
    
    if (!res.ok) {
      const errorText = await res.text();
      console.error(`[API] ${path} error response:`, errorText);
      throw new Error(`${res.status}: ${errorText}`);
    }
    
    const data = await res.json();
    console.log(`[API] ${path} success:`, data);
    return data;
  } catch (err) {
    console.error(`[API] ${path} failed:`, err);
    throw err;
  }
}

export interface BoatState {
  team: string;
  lat: number;
  lng: number;
  heading: number;
  speed: number;
  rank: number;
  vmg: number;
  twd: number;
  tws: number;
  trail: { lat: number; lng: number }[];
}

export interface RaceState {
  race: string;
  timestamp: string;
  timestamp_idx: number;
  total_timestamps: number;
  metadata: { teams: string; avg_tws: number; avg_twd: number; race_start: string };
  course: {
    marks: { compound: string; name: string; lat: number; lng: number }[];
    sequence: string[];
    boundary: { lat: number; lng: number }[];
  };
  boats: BoatState[];
  wind: { direction: number; speed: number };
  available_races: string[];
}

export interface WinProb {
  team: string;
  win_probability: number;
  rank: number;
  dirty_air_score: number;
  dirty_air_source?: string;
}

export interface Explanation {
  team: string;
  win_probability: number;
  explanation: { summary: string; negatives: string[]; positives: string[] };
  contributions: { feature: string; label: string; value: number; importance: number; contribution: number }[];
  dirty_air: { score: number; source?: string; nearest_distance_m: number };
}

export const api = {
  raceState: (race: string, timestamp_idx: number) =>
    post<RaceState>('/race_state', { race, timestamp_idx }),

  predict: (race: string, timestamp_idx: number) =>
    post<{ probabilities: WinProb[]; timestamp: string }>('/predict', { race, timestamp_idx }),

  explain: (race: string, team: string, timestamp_idx: number, init?: RequestInit) =>
    post<Explanation>('/explain', { race, team, timestamp_idx }, init),

  chat: (message: string, race: string, team?: string, timestamp_idx?: number) =>
    post<{ response: string; source: string }>('/chat', { message, race, team, timestamp_idx }),
};
