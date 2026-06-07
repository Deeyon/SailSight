# SailGP Race Intelligence Platform

ML-powered analytics, visualization, and chatbot system for SailGP racing data. Predicts win probability per team, models dirty air effects, explains predictions with feature contributions, and visualizes races in a real-time F1-style dashboard.

> **Future work:** We intend to integrate SailGP's existing VR visualization system for immersive 3D race replay.

## Live Demo

| Component | URL |
|-----------|-----|
| Frontend | Deploy to Netlify/Vercel (see below) |
| Backend API | Deploy to Render/Railway (see below) |

## Architecture

```
/model_training/     ← Independent ML pipeline (Python, Colab-compatible)
/app/
  backend/           ← FastAPI inference API
  frontend/          ← React dashboard
/data/Bermuda/       ← SailGP dataset (boats, marks, XMLs, metadata)
```

**Two separate systems:** Training produces `model.pkl`. The web app loads it for inference only — no training in the frontend.

## Quick Start (Local)

### 1. Train the model

```bash
cd model_training
pip install -r requirements.txt
python train.py
# Output: model_training/output/model.pkl
```

### 2. Start the backend

```bash
cd app/backend
pip install -r requirements.txt
cp .env.example .env   # Add GOOGLE_AI_API_KEY for chatbot
python -m uvicorn main:app --reload --port 8000
```

### 3. Start the frontend

```bash
cd app/frontend
npm install
npm run dev
# Open http://localhost:5173
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/predict` | Win probability per team |
| POST | `/explain` | SHAP-style feature breakdown for a team |
| POST | `/race_state` | Boat positions, course, wind for visualization |
| POST | `/chat` | Google AI Studio chatbot (with local fallback) |
| GET | `/health` | Health check + model status |

### Example

```bash
curl -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -d '{"race": "Race_1", "timestamp_idx": -1}'
```

## ML Model

- **Algorithm:** XGBoost with probability calibration
- **Features:** 29 telemetry features across 4 tiers + dirty air
- **Output:** Win probability (0–1) per team, normalized across fleet

### Feature Tiers

1. **Positioning** — rank, distance to leader/boat ahead, VMG, leg progress
2. **Wind** — TWS, TWA, TWD, AWS, AWA, wind alignment
3. **Foiling** — ride heights, average ride height, variance
4. **Stability** — heel, pitch, yaw/roll/pitch rates
5. **Dirty Air** — upwind boat distance, relative angle, composite dirty air score

### Dirty Air Model

For each boat, boats ahead within 50–200m upwind contribute:

```
dirty_air_score = Σ(distance_weight × wind_alignment_weight)
```

This affects speed prediction, win probability, and is visualized as a red overlay on the race map.

## Dashboard Features

- **2D Race Map** — boats, trails, course marks (SL1→M1→LG→WG→FL), wind arrow, dirty air overlay
- **Win Probability Chart** — horizontal bar chart per team
- **Feature Breakdown** — explainability panel with positives/negatives
- **Chatbot** — floating popup (Google AI Studio + local fallback)
- **Change Race** — switch between Race_1 … Race_8
- **Playback** — scrub timeline or auto-play race replay

## Deployment

### Frontend (Netlify)

1. Connect repo, set base directory to `app/frontend`
2. Build command: `npm run build`
3. Publish directory: `dist`
4. Environment variable: `VITE_API_URL=https://your-backend.onrender.com`

### Backend (Render)

1. Create Web Service, root directory: `app/backend`
2. Build: `pip install -r requirements.txt`
3. Start: `uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Environment variables:
   - `GOOGLE_AI_API_KEY` — Google AI Studio API key
   - `CORS_ORIGINS` — your Netlify URL

> Ensure `model_training/output/model.pkl` and `data/Bermuda/` are accessible to the backend (include in repo or mount as volume).

## Demo Script

1. Open dashboard — Race_1 loads with 2D map and win probabilities
2. Click a boat on the map — feature breakdown updates
3. Toggle **Dirty Air** — see red disturbance zones behind leading boats
4. Press **Play** — watch probabilities shift in real time
5. Click **Change Race** — switch to Race_2, data reloads
6. Open chatbot — ask *"Why is GBR losing?"* or *"Who has the most dirty air?"*
7. Scrub timeline — observe probability changes at key moments

## Data

Dataset: `/data/Bermuda/` — 8 races, 1 Hz telemetry, marks, XML course definitions.

The app reads `data_dictionary.md` for column interpretation and builds feature mappings dynamically.

## Project Structure

```
model_training/
  train.py              # Main training script
  features.py           # Feature engineering
  dirty_air.py          # Dirty air model
  data_loader.py        # Dataset loading
  output/model.pkl      # Trained model artifact

app/backend/
  main.py               # FastAPI app
  services/
    model_service.py    # Inference + explainability
    data_service.py     # Race state
    chat_service.py     # Google AI chatbot
    dirty_air.py        # Dirty air (inference)
    features.py         # Feature engineering (inference)

app/frontend/
  src/
    App.tsx             # Main dashboard layout
    components/
      RaceMap.tsx       # 2D canvas visualization
      WinProbabilityChart.tsx
      FeatureBreakdown.tsx
      Chatbot.tsx
```

## License

Built for SailGP Data Challenge / Hackathon 2026.
