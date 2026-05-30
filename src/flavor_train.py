import os
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import pickle
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error

import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import Dense
from tensorflow.keras.callbacks import EarlyStopping

# Set random seed
np.random.seed(42)

# V2 Features and Targets
NUMERIC_FEATURES = ["Altitude", "Water Temperature"]
CATEGORICAL_FEATURES = [
    "Bean Origin", 
    "Processing Method", 
    "Roast Level", 
    "Brewing Method", 
    "Grind Size"
]
FLAVOR_TARGETS = ["Chocolate", "Nutty", "Caramel", "Floral", "Fruity", "Citrus"]

def generate_flavor_dataset(num_samples=8000):
    """
    Generates realistic coffee flavor profile dataset (0-100 scores for 6 flavors)
    using coffee science heuristics.
    """
    origins = ["Ethiopian", "Colombian", "Brazilian", "Kenyan", "Guatemalan"]
    processing = ["Washed", "Natural", "Honey", "Wet Hulled"]
    roasts = ["Light", "Medium", "Dark"]
    methods = ["Espresso", "Pour Over", "French Press", "Aeropress", "Cold Brew"]
    grinds = ["Coarse", "Medium-Coarse", "Medium", "Fine", "Extra Fine"]

    data = {
        "Bean Origin": np.random.choice(origins, size=num_samples),
        "Altitude": np.random.randint(900, 2200, size=num_samples),
        "Processing Method": np.random.choice(processing, size=num_samples),
        "Roast Level": np.random.choice(roasts, size=num_samples),
        "Brewing Method": np.random.choice(methods, size=num_samples),
        "Water Temperature": np.random.uniform(85.0, 98.0, size=num_samples),
        "Grind Size": np.random.choice(grinds, size=num_samples)
    }

    df = pd.DataFrame(data)

    # Initialize target columns
    for target in FLAVOR_TARGETS:
        df[target] = 0.0

    for i in range(num_samples):
        row = df.iloc[i]
        
        # Base flavor profiles
        choc, nut, carm, flor, frut, citr = 30.0, 30.0, 30.0, 15.0, 15.0, 15.0
        
        # Origin influences
        if row["Bean Origin"] == "Ethiopian":
            flor += 25; frut += 25; citr += 25; choc -= 15; nut -= 10
        elif row["Bean Origin"] == "Kenyan":
            flor += 15; frut += 30; citr += 30; choc -= 15; nut -= 15
        elif row["Bean Origin"] == "Brazilian":
            choc += 30; nut += 30; carm += 20; flor -= 10; citr -= 12
        elif row["Bean Origin"] == "Colombian":
            choc += 20; nut += 20; carm += 25; flor -= 5; citr -= 5
        elif row["Bean Origin"] == "Guatemalan":
            choc += 25; nut += 15; carm += 20; flor += 5; citr -= 5

        # Altitude (High altitude = higher acidity/floral, low = body/sweetness)
        if row["Altitude"] > 1700:
            flor += 12; citr += 12; frut += 10; choc -= 8
        elif row["Altitude"] < 1200:
            choc += 12; nut += 10; carm += 8; flor -= 8; citr -= 8

        # Processing Method
        if row["Processing Method"] == "Washed":
            citr += 10; flor += 10; choc -= 5
        elif row["Processing Method"] == "Natural":
            frut += 15; carm += 10
        elif row["Processing Method"] == "Honey":
            carm += 12; frut += 8

        # Roast Level (Darker = chocolate/roasty/caramel, Lighter = origin/acidity/floral)
        if row["Roast Level"] == "Light":
            citr += 20; flor += 18; frut += 15; choc -= 20; nut -= 10
        elif row["Roast Level"] == "Dark":
            choc += 35; nut += 20; carm += 15; citr -= 25; flor -= 20; frut -= 20
        elif row["Roast Level"] == "Medium":
            choc += 10; nut += 10; carm += 15; flor += 2; frut += 5

        # Brewing Method & Extraction factors
        if row["Brewing Method"] == "Espresso":
            choc += 8; nut += 5; carm += 5
        elif row["Brewing Method"] == "Pour Over":
            flor += 8; citr += 8; frut += 5
            
        # Water temperature (higher temp extracts heavy chocolates/caramels)
        if row["Water Temperature"] > 94.0:
            choc += 5; carm += 5; citr -= 3
        elif row["Water Temperature"] < 89.0:
            citr += 5; choc -= 5

        # Grind Size (Fine extracts more chocolate/body, coarse is lighter/more acid-forward)
        if row["Grind Size"] in ["Fine", "Extra Fine"]:
            choc += 8; nut += 5; carm += 5
        elif row["Grind Size"] == "Coarse":
            citr += 6; flor += 6; choc -= 8

        # Add Gaussian noise
        choc += np.random.normal(0, 4)
        nut += np.random.normal(0, 4)
        carm += np.random.normal(0, 4)
        flor += np.random.normal(0, 4)
        frut += np.random.normal(0, 4)
        citr += np.random.normal(0, 4)

        # Assign and clip scores strictly between 0 and 100
        df.at[i, "Chocolate"] = np.clip(choc, 0.0, 100.0)
        df.at[i, "Nutty"] = np.clip(nut, 0.0, 100.0)
        df.at[i, "Caramel"] = np.clip(carm, 0.0, 100.0)
        df.at[i, "Floral"] = np.clip(flor, 0.0, 100.0)
        df.at[i, "Fruity"] = np.clip(frut, 0.0, 100.0)
        df.at[i, "Citrus"] = np.clip(citr, 0.0, 100.0)

    # Round to integers for cleaner flavor notes
    for target in FLAVOR_TARGETS:
        df[target] = df[target].round().astype(int)

    return df

def build_flavor_model(input_dim):
    """
    Builds a multi-output dense neural network.
    Output layer has 6 nodes for the 6 flavor notes.
    """
    model = Sequential([
        Dense(64, activation="relu", input_shape=(input_dim,)),
        Dense(32, activation="relu"),
        Dense(16, activation="relu"),
        Dense(6)  # 6 outputs for regression (no activation to allow linear scaling)
    ])
    
    model.compile(
        optimizer="adam",
        loss="mse",
        metrics=["mae"]
    )
    return model

def plot_radar_chart(categories, profile1, label1, profile2, label2, save_path="plots/flavor_radar_chart.png"):
    """
    Generates a high-quality spider/radar chart comparing two flavor profiles.
    """
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    
    # Number of variables
    N = len(categories)
    
    # What will be the angle of each axis in the plot? (we divide the plot / number of variable)
    angles = [n / float(N) * 2 * np.pi for n in range(N)]
    angles += angles[:1]  # Complete the loop
    
    fig, ax = plt.subplots(figsize=(7, 7), subplot_kw=dict(polar=True))
    
    # Draw one axe per variable + add labels
    plt.xticks(angles[:-1], categories, color='grey', size=11)
    
    # Draw ylabels
    ax.set_rlabel_position(0)
    plt.yticks([20, 40, 60, 80, 100], ["20", "40", "60", "80", "100"], color="grey", size=8)
    plt.ylim(0, 100)
    
    # Plot Profile 1 (Ethiopian Light Wash)
    values1 = list(profile1)
    values1 += values1[:1]
    ax.plot(angles, values1, linewidth=2, linestyle='solid', color='deepskyblue', label=label1)
    ax.fill(angles, values1, 'deepskyblue', alpha=0.15)
    
    # Plot Profile 2 (Brazilian Dark Natural)
    values2 = list(profile2)
    values2 += values2[:1]
    ax.plot(angles, values2, linewidth=2, linestyle='solid', color='saddlebrown', label=label2)
    ax.fill(angles, values2, 'saddlebrown', alpha=0.15)
    
    plt.title("Coffee Flavor Profile Radar Comparison (V2 Predicted)", size=14, y=1.1)
    plt.legend(loc='upper right', bbox_to_anchor=(0.1, 0.1))
    plt.tight_layout()
    plt.savefig(save_path)
    plt.close()
    print(f"Radar chart saved to {save_path}")

def train_flavor_pipeline():
    print("Step 1: Generating synthetic flavor dataset...")
    df = generate_flavor_dataset(num_samples=8000)
    os.makedirs("data", exist_ok=True)
    df.to_csv("data/flavor_dataset.csv", index=False)
    print("Saved dataset to data/flavor_dataset.csv")
    
    # Set up preprocessing pipeline
    X_raw = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[FLAVOR_TARGETS].values
    
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(sparse_output=False, handle_unknown="ignore"), CATEGORICAL_FEATURES)
        ]
    )
    
    X = preprocessor.fit_transform(X_raw)
    
    # Save the V2 flavor preprocessor
    os.makedirs("models", exist_ok=True)
    with open("models/flavor_preprocessor.pkl", "wb") as f:
        pickle.dump(preprocessor, f)
    print("Saved flavor preprocessor to models/flavor_preprocessor.pkl")
    
    # Train-test split
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    print("\nStep 2: Building and training multi-output model...")
    model = build_flavor_model(input_dim=X.shape[1])
    
    early_stop = EarlyStopping(monitor="val_loss", patience=5, restore_best_weights=True, verbose=1)
    
    history = model.fit(
        X_train, y_train,
        validation_data=(X_test, y_test),
        epochs=50,
        batch_size=32,
        callbacks=[early_stop],
        verbose=1
    )
    
    # Evaluate
    y_pred = model.predict(X_test)
    
    print("\n================ V2 FLAVOR EVALUATION ================")
    for idx, flavor in enumerate(FLAVOR_TARGETS):
        mae = mean_absolute_error(y_test[:, idx], y_pred[:, idx])
        rmse = np.sqrt(mean_squared_error(y_test[:, idx], y_pred[:, idx]))
        print(f"Flavor {flavor:10} - MAE: {mae:.2f} | RMSE: {rmse:.2f}")
    print("======================================================")
    
    # Save model
    model.save("models/flavor_model.keras")
    print("Saved flavor model to models/flavor_model.keras")
    
    # Plot training loss
    plt.figure(figsize=(8, 5))
    plt.plot(history.history["loss"], label="Train Loss (MSE)")
    plt.plot(history.history["val_loss"], label="Val Loss (MSE)")
    plt.title("Model Training Loss (V2 Flavor Predictor)")
    plt.xlabel("Epoch")
    plt.ylabel("Loss (MSE)")
    plt.legend()
    plt.grid(True, linestyle="--", alpha=0.6)
    plt.tight_layout()
    plt.savefig("plots/flavor_training_loss.png")
    plt.close()
    
    # Generate radar chart with predictions
    # Define two dummy configurations for flavor radar comparison
    # Configuration 1: A light roast washing Ethiopian Pour Over at 1800m
    config1 = pd.DataFrame([{
        "Bean Origin": "Ethiopian",
        "Altitude": 1800,
        "Processing Method": "Washed",
        "Roast Level": "Light",
        "Brewing Method": "Pour Over",
        "Water Temperature": 92.0,
        "Grind Size": "Medium"
    }])
    
    # Configuration 2: A dark roast natural Brazilian Espresso at 1000m
    config2 = pd.DataFrame([{
        "Bean Origin": "Brazilian",
        "Altitude": 1000,
        "Processing Method": "Natural",
        "Roast Level": "Dark",
        "Brewing Method": "Espresso",
        "Water Temperature": 95.0,
        "Grind Size": "Fine"
    }])
    
    proc_c1 = preprocessor.transform(config1)
    proc_c2 = preprocessor.transform(config2)
    
    pred_c1 = model.predict(proc_c1)[0]
    pred_c2 = model.predict(proc_c2)[0]
    
    # Clean radar predictions to make sure they are positive
    pred_c1 = np.clip(pred_c1, 0, 100)
    pred_c2 = np.clip(pred_c2, 0, 100)
    
    plot_radar_chart(
        categories=FLAVOR_TARGETS,
        profile1=pred_c1,
        label1="Ethiopian Light Wash Pour Over",
        profile2=pred_c2,
        label2="Brazilian Dark Natural Espresso"
    )

if __name__ == "__main__":
    train_flavor_pipeline()
