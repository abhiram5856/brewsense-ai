# ☕ BrewSense AI — Coffee Experience Intelligence System

BrewSense AI is a complete, portfolio-grade machine learning project that models coffee science and user psychology to predict coffee enjoyment, estimate complex flavor notes, and recommend the optimal coffee recipe tailored to a user's emotional and physical state.

---

## 🌟 Project Architecture & Vision

Unlike typical simple tutorial projects, BrewSense AI operates on a multi-stage machine learning pipeline combining:
1. **Coffee Science**: Modelling chemical extraction variables (extraction temp, grind size, bean altitude, origin roast curves).
2. **User Psychology**: Incorporating physical states (sleep quality, circadian time of day, current mood, energy levels, stress levels).
3. **Deep Learning**: Leveraging multi-layer neural networks built in TensorFlow/Keras for complex regression curves.
4. **Candidate-Scoring Recommendation**: Powering a ranking engine that scores a 300-recipe search space to deliver the ideal cup.

---

## 📁 Repository Structure

```text
brewsense-ai/
├── data/
│   ├── brewsense_dataset.csv       # V1 Satisfaction synthetic data (8,000 rows)
│   └── flavor_dataset.csv          # V2 Flavor profile synthetic data (8,000 rows)
├── models/
│   ├── preprocessor.pkl            # V1 scikit-learn preprocessor pipeline
│   ├── satisfaction_model.keras    # V1 Neural Network satisfaction model
│   ├── flavor_preprocessor.pkl     # V2 scikit-learn preprocessor pipeline
│   ├── flavor_model.keras          # V2 Neural Network flavor profile model
│   └── satisfaction_metrics.txt    # V1 evaluation metrics
├── notebooks/
│   └── BrewSense_AI_Demo.ipynb     # Demonstration notebook copy
├── plots/
│   ├── training_loss.png           # V1 Loss curves (MSE)
│   ├── prediction_vs_actual.png    # V1 True vs Predicted scatter plot
│   ├── flavor_training_loss.png    # V2 Loss curves (MSE)
│   └── flavor_radar_chart.png      # V2 Polar radar comparison chart
├── src/
│   ├── generate_dataset.py         # V1 Satisfaction data synthesizer
│   ├── preprocess.py               # Preprocessing utilities (ColumnTransformer)
│   ├── train.py                    # V1 Satisfaction model trainer
│   ├── predict.py                  # Interactive CLI for satisfaction prediction
│   ├── flavor_train.py             # V2 Flavor model trainer and radar plotter
│   ├── flavor_predict.py           # Interactive CLI for flavor profiling
│   └── recommender.py              # V3 AI Barista Recommendation Engine
├── requirements.txt                # Project dependencies
├── README.md                       # Documentation, Concept Summaries, and Q&A
└── notebook.ipynb                  # Demonstration notebook at root level
```

---

## 🚀 Setup & Execution Guide

### 1. Prerequisites
Make sure Python 3.10+ is installed on your system.

### 2. Environment Setup
Clone the repository, create a local Python virtual environment, and install dependencies:
```powershell
# Create virtual environment
python -m venv .venv

# Activate virtual environment (Windows Powershell)
.\.venv\Scripts\activate.ps1

# Install required dependencies
pip install -r requirements.txt
```

### 3. Running the Pipeline
You can run the entire pipeline stages sequentially:

```powershell
# Generate Phase 1 (V1) dataset
python src/generate_dataset.py

# Preprocess & Train Phase 1 (V1) Satisfaction Predictor
python src/train.py

# Run interactive Satisfaction Predictor CLI
python src/predict.py

# Preprocess & Train Phase 2 (V2) Multi-Output Flavor Predictor
python src/flavor_train.py

# Run interactive Flavor Predictor CLI
python src/flavor_predict.py

# Run the final Phase 3 (V3) AI Barista Recommendation Engine
python src/recommender.py
```

*Note: You can run programmatic tests for any CLI script by appending the `--test` flag:*
```powershell
python src/recommender.py --test
```

---

## 🧠 Phase-by-Phase Technical Breakdown

### PHASE 1 — V1 (Coffee Satisfaction Predictor)

#### 📝 Concepts Learned
- **Regression Analysis**: Mapping categorical states and numeric features to a continuous output range (1.0 to 10.0 score) using mean squared error optimization.
- **Categorical Encoding & Normalization**: Combining Scikit-learn's `ColumnTransformer` with `OneHotEncoder(sparse_output=False)` for category representations and `StandardScaler` to prevent feature magnitude bias.
- **Regularization & Early Stopping**: Employing `EarlyStopping` callbacks in Keras to monitor validation loss and roll back weights to the optimal epoch, preventing overfitting on synthetic data.

#### 🎙️ Mock Interview Q&A

**Q1: What is the difference between Mean Absolute Error (MAE) and Mean Squared Error (MSE)? When would you use one over the other?**
* **Answer**: MAE represents the average magnitude of absolute errors (linear penalty), while MSE squares the errors before averaging them (quadratic penalty). Because MSE squares errors, it heavily penalizes larger errors/outliers compared to smaller errors. You would use **MSE** when large errors are particularly undesirable or dangerous (e.g., predicting a safety score or flight trajectory), and **MAE** when you want a robust metric that is less sensitive to noise/outliers and represents the average error in original units.

**Q2: Why do we normalize or scale numerical features before feeding them into a Neural Network? What happens if we don't?**
* **Answer**: Neural Networks use gradient descent to find optimal weights. If numeric features have widely different scales (e.g., altitude in thousands vs. hours of sleep in single digits), the gradients with respect to weights of larger-scale features will dominate updates, causing the training process to oscillate or diverge. Scaling (e.g., standard scaling to zero-mean and unit-variance) ensures the optimization surface is spherical, resulting in stable, faster training and convergence.

---

### PHASE 2 — V2 (Flavor Profile Predictor)

#### 📝 Concepts Learned
- **Multi-Output Regression**: Training a single neural network to predict multiple continuous features simultaneously (`Chocolate`, `Nutty`, `Caramel`, `Floral`, `Fruity`, `Citrus`).
- **Feature Extraction Relationships**: Designing the network to learn shared representation layers (dense nodes) that map extraction variables to chemical sensory profiles.
- **Polar Radar Visualizations**: Transforming raw multidimensional vector output into radial coordinates using Matplotlib polar subplots to visualize sensory notes.

#### 🎙️ Mock Interview Q&A

**Q1: How does a multi-output neural network differ from training separate single-output networks? What are the advantages?**
* **Answer**: A multi-output network has a shared hidden representation layer and a final layer with multiple output nodes, updating weights collectively. In contrast, separate single-output models train isolated weights for each target. The multi-output model is highly advantageous because:
  1. It is computationally cheaper, requiring only one forward-pass to predict all flavor notes.
  2. It leverages **multi-task learning**, allowing the network to capture correlation and dependencies between outputs (e.g., learning that a coffee high in acidity/floral notes is typically lower in chocolate/nutty body).

**Q2: How do you handle target variables with different scales in a multi-output regression model?**
* **Answer**: If targets have different scales (e.g. one output ranges 0-1 and another ranges 0-100), the loss function (MSE) will be dominated by the larger-scale targets, ignoring error on the smaller ones. To resolve this, you can:
  1. Normalize/scale the target variables during preprocessing and unscale predictions at inference time.
  2. Use a weighted loss function in Keras, assigning a higher loss weight to small-scale targets to balance gradient updates during training.

---

### PHASE 3 — V3 (AI Barista Recommendation Engine)

#### 📝 Concepts Learned
- **Candidate Generation & Ranking**: Generating a discrete grid search space of all possible recipe combinations, executing inference in batch, and sorting predictions to locate the maximum expected reward.
- **Model Chaining**: Integrating two neural networks into a single inference pipeline, using the output of V1 to identify the coffee configuration, and using that configuration to query the V2 flavor model.
- **Mapping Heuristics**: Embedding domain-expert coffee science (optimal grind sizes, water temps, and processing methods matching roast levels and origins) directly into the recommendation pipeline.

#### 🎙️ Mock Interview Q&A

**Q1: What is candidate generation and scoring in recommendation engines, and why is this approach scalable compared to calculating similarities on the fly?**
* **Answer**: In modern recommendation systems (like YouTube's two-stage system), the pipeline is split into **candidate generation** (filtering millions of items down to hundreds of high-potential options using lightweight rules) and **candidate scoring** (ranking the remaining candidates using complex ML models). This approach is highly scalable because the heavy deep learning inference is restricted to a small subset of candidate items, enabling real-time execution speeds.

**Q2: How does the AI Barista Recommender prevent recommendation bias or repetitive output for static user states?**
* **Answer**: To prevent static user states from always yielding identical recommendations (which leads to user fatigue), we can introduce **diversity heuristics**:
  1. **Epsilon-Greedy Exploration**: Recommending a random high-scoring coffee (e.g. top 5 instead of top 1) with a probability of 10-15%.
  2. **Frequency Capping / Penalization**: Keeping track of a user's recent brews and applying a temporal penalty to the expected satisfaction score of recently selected coffees to force variety.
