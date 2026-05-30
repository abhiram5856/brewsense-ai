import os
# Suppress TensorFlow logging warnings for a cleaner output
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import Dense
from tensorflow.keras.callbacks import EarlyStopping

from preprocess import preprocess_training_data

def build_model(input_dim):
    """
    Builds the specified neural network architecture:
    Dense(64) -> Dense(32) -> Dense(16) -> Dense(1)
    """
    model = Sequential([
        Dense(64, activation="relu", input_shape=(input_dim,)),
        Dense(32, activation="relu"),
        Dense(16, activation="relu"),
        Dense(1)  # Linear activation for regression
    ])
    
    model.compile(
        optimizer="adam",
        loss="mse",
        metrics=["mae"]
    )
    return model

def plot_loss(history, save_path="plots/training_loss.png"):
    """
    Plots training and validation loss curves over epochs.
    """
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    plt.figure(figsize=(8, 5))
    plt.plot(history.history["loss"], label="Train Loss (MSE)")
    plt.plot(history.history["val_loss"], label="Val Loss (MSE)")
    plt.title("Model Training Loss (V1 Satisfaction Predictor)")
    plt.xlabel("Epoch")
    plt.ylabel("Loss (MSE)")
    plt.legend()
    plt.grid(True, linestyle="--", alpha=0.6)
    plt.tight_layout()
    plt.savefig(save_path)
    plt.close()
    print(f"Loss plot saved to {save_path}")

def plot_predictions(y_true, y_pred, save_path="plots/prediction_vs_actual.png"):
    """
    Plots a scatter plot comparing actual scores against predicted scores.
    """
    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    plt.figure(figsize=(8, 5))
    plt.scatter(y_true, y_pred, alpha=0.3, color="saddlebrown", label="Predictions")
    
    # Perfect prediction line
    min_val, max_val = min(y_true), max(y_true)
    plt.plot([min_val, max_val], [min_val, max_val], color="darkorange", linestyle="--", lw=2, label="Ideal")
    
    plt.title("Predictions vs. Actual Satisfaction Scores")
    plt.xlabel("Actual Score (1-10)")
    plt.ylabel("Predicted Score (1-10)")
    plt.legend()
    plt.grid(True, linestyle="--", alpha=0.6)
    plt.tight_layout()
    plt.savefig(save_path)
    plt.close()
    print(f"Predictions vs Actual plot saved to {save_path}")

def train_pipeline():
    """
    Loads data, trains the model, evaluates metrics, and outputs artifacts.
    """
    print("Step 1: Preprocessing raw dataset...")
    X, y, feature_names = preprocess_training_data()
    
    # Split into train (80%) and test (20%) sets
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    print(f"Train split size: {X_train.shape[0]} samples")
    print(f"Test split size: {X_test.shape[0]} samples")
    
    print("\nStep 2: Building neural network model...")
    model = build_model(input_dim=X.shape[1])
    model.summary()
    
    # Define early stopping to prevent overfitting
    early_stop = EarlyStopping(
        monitor="val_loss",
        patience=5,
        restore_best_weights=True,
        verbose=1
    )
    
    print("\nStep 3: Training model...")
    history = model.fit(
        X_train, y_train,
        validation_data=(X_test, y_test),
        epochs=50,
        batch_size=32,
        callbacks=[early_stop],
        verbose=1
    )
    
    print("\nStep 4: Evaluating model performance...")
    y_pred = model.predict(X_test).flatten()
    
    # Compute metrics
    mae = mean_absolute_error(y_test, y_pred)
    mse = mean_squared_error(y_test, y_pred)
    rmse = np.sqrt(mse)
    r2 = r2_score(y_test, y_pred)
    
    print("\n================ EVALUATION METRICS ================")
    print(f"Mean Absolute Error (MAE):     {mae:.4f}")
    print(f"Mean Squared Error (MSE):      {mse:.4f}")
    print(f"Root Mean Squared Error (RMSE): {rmse:.4f}")
    print(f"R-squared (R²) Score:          {r2:.4f}")
    print("====================================================")
    
    # Save the model
    os.makedirs("models", exist_ok=True)
    model_save_path = "models/satisfaction_model.keras"
    model.save(model_save_path)
    print(f"Model saved to {model_save_path}")
    
    # Plotting
    plot_loss(history)
    plot_predictions(y_test, y_pred)
    
    # Output metrics to file for reference or programmatic check
    metrics_path = "models/satisfaction_metrics.txt"
    with open(metrics_path, "w") as f:
        f.write(f"MAE: {mae:.6f}\n")
        f.write(f"MSE: {mse:.6f}\n")
        f.write(f"RMSE: {rmse:.6f}\n")
        f.write(f"R2: {r2:.6f}\n")

if __name__ == "__main__":
    train_pipeline()
