# ☕ BrewSense AI — Enterprise Coffee Experience Intelligence

BrewSense AI is a production-ready machine learning platform that applies coffee science, user psychology, and deep neural networks to forecast coffee satisfaction, profile extraction flavors, and recommend custom recipes based on a user's biological and emotional state. It includes a local interactive dashboard and a **SHAP (SHapley Additive exPlanations) Interpretability Layer** that explains *why* the AI made a recommendation.

---

## 🎨 Application Screenshots

### 1. Unified Dashboard
![BrewSense AI Dashboard](docs/assets/dashboard.png)

### 2. Personalized AI Recommendations
![AI Barista Recommendation Card](docs/assets/recommendation.png)

### 3. SHAP Model Explanations
![SHAP Feature Importance Analysis](docs/assets/shap_explanation.png)

---

## 🔬 System Architecture Flowchart

```text
  [ User State Inputs ]
  (Mood, Sleep, Stress, Energy, Time)
           │
           ▼
  ┌────────────────────────┐
  │   ColumnTransformer    │ ◄── [ Preprocessing Pipeline ]
  │  (Scaling & Encoding)  │
  └──────────┬─────────────┘
             │
             ├──► Preprocessed Vector (28 Features)
             │             │
             │             ▼
             │   ┌───────────────────┐
             │   │ Satisfaction model│ ──► [ Predicts Score (1-10) ]
             │   │      (Keras)      │
             │   └─────────┬─────────┘
             │             │
             │             ▼
             │   ┌───────────────────┐
             │   │ SHAP Explainability│ ──► [ Computes SHAP Values ]
             │   │ (KernelExplainer) │
             │   └─────────┬─────────┘
             │             │
             │             ▼
             │   ┌───────────────────┐
             │   │   AI Recommender  │
             │   │ (Candidate Ranker)│
             │   └─────────┬─────────┘
             │             │
             ▼             ▼
  ┌────────────────────────┐
  │   Flavor Profile model │ ◄── [ Maps Coffee Params to standard extraction ]
  │    (6-Output Keras)    │
  └──────────┬─────────────┘
             │
             ▼
  [ Predicted Flavor Notes ]
  (Chocolate, Nutty, Caramel, Floral, Fruity, Citrus)
```

---

## 🚀 Key Features

* **Biologically-Aware Recommendations**: Models variables like sleep hours and circadian time of day to determine caffeine requirements.
* **Dual Neural Network Models**:
  * **V1 Model**: Predicts expected satisfaction (Regression, $R^2 = 84.2\%$).
  * **V2 Model**: Evaluates extraction notes (Multi-Output Regression, $\text{MAE} \approx 3.5\%$).
* **Model-Agnostic Interpretability (SHAP)**: Explains the contribution of individual user variables and coffee attributes to the final satisfaction forecast.
* **Streamlit Custom Aesthetic**: Headless deployment configuration featuring a copper theme (`#B87333`) and interactive sidebar forms.
* **Robust Test Coverage**: Includes a `pytest` suite ensuring dataset integrity and preprocessing correctness.

---

## 📂 Installation & Local Launch

```bash
# Create local virtual environment
python -m venv .venv

# Activate virtual environment (Windows Powershell)
.\.venv\Scripts\activate.ps1

# Install exact working dependency versions
pip install -r requirements.txt

# Run the Streamlit Dashboard
streamlit run src/app.py
```

*For step-by-step public deployment setup (Streamlit Cloud & Hugging Face Spaces), read the [DEPLOYMENT.md](DEPLOYMENT.md) guide.*

---

## 🧠 SHAP Explainability & Interpretability

To prevent the neural network from behaving like an opaque "black box", BrewSense AI integrates a **SHAP explainability module** using a model-agnostic `KernelExplainer`. 

Every time a coffee recipe is recommended, BrewSense:
1. Feeds the user input and coffee details into the preprocessor to generate a 28-dimensional feature vector.
2. Runs SHAP calculations against a background reference sample of the training distribution to determine how much each variable pushed the predicted score up or down relative to the baseline score ($\approx 6.0$).
3. Generates a **Waterfall Score Journey** detailing the accumulative changes and a **Feature Contribution Bar Chart** displaying the active variables.
4. Synthesizes a natural language explanation mapping the mathematical SHAP impacts to human-readable barista insights.

---

## 🎙️ Concept Summaries & Q&A

For details on regression metrics, multi-task learning, and candidate ranking algorithms, check out the concept walkthroughs and mock interview questions inside the [README_archive.md](README.md) or see our codebase implementations:
* [preprocess.py](src/preprocess.py) — Preprocessing and ColumnTransformer logic.
* [train.py](src/train.py) — Satisfaction Model Training.
* [flavor_train.py](src/flavor_train.py) — Flavor Profiling Model Training.
* [explainability.py](src/explainability.py) — SHAP Interpretability Logic.
* [recommender.py](src/recommender.py) — AI Barista Search Space Ranking.

---

## 🗺️ Future Roadmap

* **Epsilon-Greedy Diversity**: Injecting exploration factors to prevent recommendation fatigue for static user profiles.
* **Barcode Scanning Integration**: Allowing users to scan coffee bean retail packaging to automatically extract processing method, origin, and roast curves.
* **Real-time Reinforcement Learning**: Allowing users to submit rating feedback to update model weights in real-time.
