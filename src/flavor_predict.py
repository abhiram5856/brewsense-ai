import os
# Suppress TensorFlow logging warnings for clean CLI experience
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import sys
import pickle
import pandas as pd
import numpy as np
import tensorflow as tf

VALID_ORIGINS = ["Ethiopian", "Colombian", "Brazilian", "Kenyan", "Guatemalan"]
VALID_PROCESSING = ["Washed", "Natural", "Honey", "Wet Hulled"]
VALID_ROASTS = ["Light", "Medium", "Dark"]
VALID_METHODS = ["Espresso", "Pour Over", "French Press", "Aeropress", "Cold Brew"]
VALID_GRINDS = ["Coarse", "Medium-Coarse", "Medium", "Fine", "Extra Fine"]
FLAVOR_TARGETS = ["Chocolate", "Nutty", "Caramel", "Floral", "Fruity", "Citrus"]

def load_flavor_artifacts(model_path="models/flavor_model.keras", preprocessor_path="models/flavor_preprocessor.pkl"):
    """
    Loads and returns the trained V2 flavor model and its preprocessor.
    """
    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Flavor model not found at {model_path}. Please train flavor_train.py first.")
    if not os.path.exists(preprocessor_path):
        raise FileNotFoundError(f"Flavor preprocessor not found at {preprocessor_path}.")
        
    model = tf.keras.models.load_model(model_path)
    with open(preprocessor_path, "rb") as f:
        preprocessor = pickle.load(f)
    return model, preprocessor

def get_choice_input(prompt, valid_choices):
    """
    Prompts user for choice from list and validates.
    """
    print(f"\n{prompt}")
    for idx, choice in enumerate(valid_choices, 1):
        print(f"  {idx}. {choice}")
    while True:
        try:
            choice_num = int(input("Select option number: ").strip())
            if 1 <= choice_num <= len(valid_choices):
                return valid_choices[choice_num - 1]
            else:
                print(f"Invalid option. Please enter a number between 1 and {len(valid_choices)}.")
        except ValueError:
            print("Please enter a valid integer.")

def get_numeric_input(prompt, min_val, max_val, is_float=False):
    """
    Prompts user for numeric input and validates.
    """
    type_name = "number" if is_float else "integer"
    while True:
        try:
            val_str = input(f"\n{prompt} ({min_val} to {max_val}): ").strip()
            val = float(val_str) if is_float else int(val_str)
            if min_val <= val <= max_val:
                return val
            else:
                print(f"Value must be between {min_val} and {max_val}.")
        except ValueError:
            print(f"Please enter a valid {type_name}.")

def predict_flavors(model, preprocessor, input_dict):
    """
    Preprocesses flavor inputs and returns a dict mapping flavor names to scores (0-100).
    """
    df = pd.DataFrame([input_dict])
    X_processed = preprocessor.transform(df)
    preds = model.predict(X_processed, verbose=0)[0]
    preds = np.clip(preds, 0.0, 100.0)
    
    # Map predictions to dictionary and round them
    return {FLAVOR_TARGETS[i]: int(round(preds[i])) for i in range(len(FLAVOR_TARGETS))}

def print_flavor_bars(flavor_dict):
    """
    Prints a beautiful ASCII representation of predicted flavor scores.
    """
    print("\n" + "-"*40)
    print("      Predicted Flavor Profile")
    print("-"*40)
    for flavor, score in flavor_dict.items():
        # Represent score as a bar of length 10
        bar_len = int(score // 10)
        bar = "#" * bar_len + "-" * (10 - bar_len)
        print(f"  {flavor:11}: [{bar}] {score}/100")
    print("-"*40)

def main():
    try:
        model, preprocessor = load_flavor_artifacts()
    except Exception as e:
        print(f"Error loading flavor assets: {e}")
        sys.exit(1)
        
    print("\n" + "="*50)
    print("      BrewSense AI - Flavor Profile Predictor")
    print("="*50)
    
    # Collect inputs
    origin = get_choice_input("Select Bean Origin:", VALID_ORIGINS)
    altitude = get_numeric_input("Enter cultivation Altitude (meters):", 500, 3000)
    processing = get_choice_input("Select Processing Method:", VALID_PROCESSING)
    roast = get_choice_input("Select Roast Level:", VALID_ROASTS)
    method = get_choice_input("Select Brewing Method:", VALID_METHODS)
    water_temp = get_numeric_input("Enter Water Temperature (C):", 70, 105, is_float=True)
    grind = get_choice_input("Select Grind Size:", VALID_GRINDS)

    user_input = {
        "Bean Origin": origin,
        "Altitude": altitude,
        "Processing Method": processing,
        "Roast Level": roast,
        "Brewing Method": method,
        "Water Temperature": water_temp,
        "Grind Size": grind
    }

    print("\nPredicting flavor profile...")
    try:
        flavor_profile = predict_flavors(model, preprocessor, user_input)
        print_flavor_bars(flavor_profile)
    except Exception as e:
        print(f"Prediction failed: {e}")

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        # Run standard test input
        model, preprocessor = load_flavor_artifacts()
        test_input = {
            "Bean Origin": "Ethiopian",
            "Altitude": 1800,
            "Processing Method": "Washed",
            "Roast Level": "Light",
            "Brewing Method": "Pour Over",
            "Water Temperature": 92.0,
            "Grind Size": "Medium"
        }
        flavors = predict_flavors(model, preprocessor, test_input)
        print("Test prediction successful:")
        print(flavors)
    else:
        main()
