# SailGP ML Training Pipeline

Independent training system — no frontend dependencies.

## Colab Usage

```python
# Upload this folder + data/Bermuda to Colab, then:
!pip install -r requirements.txt
!python train.py
# Download output/model.pkl
```

## Output

- `output/model.pkl` — trained XGBoost model + scaler + feature importance
- `output/training_report.json` — metrics and top features

## Run Locally

```bash
pip install -r requirements.txt
python train.py
```
