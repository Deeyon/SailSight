"""Google AI Studio chatbot integration."""
import httpx
from config import GOOGLE_AI_API_KEY, GOOGLE_AI_MODEL
from services.model_service import predict_race, explain_team
from services.data_service import get_race_state


SYSTEM_PROMPT = """You are the SailGP Race Intelligence assistant. You help analysts understand
race predictions, dirty air effects, and tactical decisions.

You have access to ML model outputs with SHAP-style feature contributions.
Key concepts:
- Win probability: 0-1 chance each team wins, normalized across fleet
- Dirty air: when a boat trails another within 50-200m upwind, speed and win probability drop
- VMG: velocity made good toward the mark
- Feature contributions show which telemetry factors drive predictions

Be concise, tactical, and data-driven. Reference specific teams and metrics when available.
"""


async def chat(message: str, race: str = "Race_1", team: str | None = None, timestamp_idx: int = -1) -> dict:
    predictions = predict_race(race, timestamp_idx)
    race_state = get_race_state(race, timestamp_idx)

    context_parts = [
        f"Current race: {race}",
        f"Timestamp: {predictions.get('timestamp', 'unknown')}",
        f"Win probabilities: {predictions.get('probabilities', [])}",
    ]

    if team:
        explanation = explain_team(race, team, timestamp_idx)
        context_parts.append(f"Explanation for {team}: {explanation.get('explanation', {})}")
        context_parts.append(f"Dirty air: {explanation.get('dirty_air', {})}")
        context_parts.append(f"Top contributions: {explanation.get('contributions', [])[:5]}")
    else:
        leader = predictions["probabilities"][0] if predictions.get("probabilities") else None
        if leader:
            explanation = explain_team(race, leader["team"], timestamp_idx)
            context_parts.append(f"Leader explanation: {explanation.get('explanation', {})}")

    context_parts.append(f"Boat positions: {[{'team': b['team'], 'rank': b['rank'], 'speed': b['speed']} for b in race_state.get('boats', [])]}")

    context = "\n".join(context_parts)

    if not GOOGLE_AI_API_KEY:
        return _fallback_response(message, context, predictions, team)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GOOGLE_AI_MODEL}:generateContent"
            payload = {
                "contents": [{
                    "role": "user",
                    "parts": [{"text": f"{SYSTEM_PROMPT}\n\nRace context:\n{context}\n\nUser question: {message}"}],
                }],
                "generationConfig": {"temperature": 0.7, "maxOutputTokens": 1024},
            }
            resp = await client.post(url, params={"key": GOOGLE_AI_API_KEY}, json=payload)
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return {"response": text, "source": "google_ai"}
    except Exception as e:
        fallback = _fallback_response(message, context, predictions, team)
        fallback["note"] = f"Google AI unavailable ({e}). Using local analysis."
        return fallback


def _fallback_response(message: str, context: str, predictions: dict, team: str | None) -> dict:
    msg = message.lower()
    probs = predictions.get("probabilities", [])

    if "why" in msg and ("losing" in msg or "lose" in msg):
        target = team or (probs[-1]["team"] if probs else "unknown")
        from services.model_service import explain_team
        exp = explain_team(predictions["race"], target, predictions.get("timestamp_idx", -1))
        neg = exp.get("explanation", {}).get("negatives", [])
        return {
            "response": f"{target} is struggling because: " + "; ".join(neg[:4]) if neg else f"No detailed data for {target}.",
            "source": "local",
        }

    if "probability" in msg or "changed" in msg:
        lines = [f"{p['team']}: {p['win_probability']*100:.1f}%" for p in probs[:5]]
        return {"response": "Current win probabilities:\n" + "\n".join(lines), "source": "local"}

    if "dirty air" in msg:
        dirty = [(p["team"], p.get("dirty_air_score", 0), p.get("dirty_air_source")) for p in probs]
        dirty.sort(key=lambda x: -x[1])
        lines = [f"{t}: score {s:.2f}" + (f" (from {src})" if src else "") for t, s, src in dirty[:5]]
        return {"response": "Dirty air exposure:\n" + "\n".join(lines), "source": "local"}

    leader = probs[0] if probs else None
    if leader:
        return {
            "response": f"{leader['team']} leads with {leader['win_probability']*100:.1f}% win probability. Ask about dirty air, feature contributions, or why a team is losing.",
            "source": "local",
        }
    return {"response": "Ask me about win probabilities, dirty air, or why a team is losing.", "source": "local"}
