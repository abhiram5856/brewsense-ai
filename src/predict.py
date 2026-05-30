import os
# Suppress TensorFlow logging warnings for clean CLI experience
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import sys
import pandas as pd
import numpy as np
import tensorflow as tf
from preprocess import load_pipeline

# Define categories to validate inputs
VALID_MOODS = ["Focused", "Relaxed", "Happy", "Tired", "Stressed"]
VALID_ORIGINS = ["Ethiopian", "Colombian", "Brazilian", "Kenyan", "Guatemalan"]
VALID_ROASTS = ["Light", "Medium", "Dark"]
VALID_METHODS = ["Espresso", "Pour Over", "French Press", "Aeropress", "Cold Brew"]
VALID_TIMES = ["Morning", "Afternoon", "Evening"]

def load_inference_artifacts(model_path="models/satisfaction_model.keras", preprocessor_path="models/preprocessor.pkl"):
    """
    Loads and returns the trained Keras model and the fitted preprocessor.
    """
    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model not found at {model_path}. Please train the model first.")
    if not os.path.exists(preprocessor_path):
        raise FileNotFoundError(f"Preprocessor not found at {preprocessor_path}. Please preprocess data first.")
        
    print("Loading BrewSense satisfaction model and preprocessor...")
    model = tf.keras.models.load_model(model_path)
    preprocessor = load_pipeline(preprocessor_path)
    return model, preprocessor

def get_choice_input(prompt, valid_choices):
    """
    Helper to prompt user for a choice from a list, validating the selection.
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
    Helper to prompt user for a numeric input, validating it is in range.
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

def predict_satisfaction(model, preprocessor, input_dict):
    """
    Preprocesses the raw input dictionary and returns the satisfaction score prediction.
    """
    df = pd.DataFrame([input_dict])
    X_processed = preprocessor.transform(df)
    pred = model.predict(X_processed, verbose=0)
    return float(pred[0][0])

def main():
    try:
        model, preprocessor = load_inference_artifacts()
    except Exception as e:
        print(f"Error loading model resources: {e}")
        sys.exit(1)
        
    print("\n" + "="*50)
    print("      BrewSense AI - Satisfaction Predictor")
    print("="*50)
    
    # Collect inputs with menu validation
    mood = get_choice_input("How are you feeling right now (Mood)?", VALID_MOODS)
    energy = get_numeric_input("What is your Energy Level?", 1, 10)
    stress = get_numeric_input("What is your Stress Level?", 1, 10)
    sleep = get_numeric_input("How many hours did you sleep last night?", 0, 10, is_float=True)
    time_of_day = get_choice_input("What time of day is it?", VALID_TIMES)
    
    origin = get_choice_input("Select Bean Origin:", VALID_ORIGINS)
    roast = get_choice_input("Select Roast Level:", VALID_ROASTS)
    method = get_choice_input("Select Brewing Method:", VALID_METHODS)
    milk = get_choice_input("Adding Milk?", ["Yes", "No"])
    sugar = get_choice_input("Adding Sugar?", ["Yes", "No"])

    user_input = {
        "Mood": mood,
        "Energy Level": energy,
        "Stress Level": stress,
        "Sleep Hours": sleep,
        "Time Of Day": time_of_day,
        "Bean Origin": origin,
        "Roast Level": roast,
        "Brewing Method": method,
        "Milk": milk,
        "Sugar": sugar
    }

    print("\nAnalyzing your coffee configuration...")
    try:
        predicted_score = predict_satisfaction(model, preprocessor, user_input)
        print("\n" + "*"*45)
        print(f"  Predicted Satisfaction Score: {predicted_score:.1f} / 10.0")
        
        # Friendly barista remark based on predicted score
        if predicted_score >= 8.5:
            print("  Barista says: This is a perfect match for your state!")
        elif predicted_score >= 6.5:
            print("  Barista says: A solid cup. Should enjoy it!")
        elif predicted_score >= 4.5:
            print("  Barista says: Decent, but we could find a better brew for you.")
        else:
            print("  Barista says: Caution! This combination might not fit your current mood/energy.")
        print("*"*45)
    except Exception as e:
        print(f"Prediction failed: {e}")

if __name__ == "__main__":
    # If standard inputs are supplied programmatically (e.g. for testing)
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        model, preprocessor = load_inference_artifacts()
        test_input = {
            "Mood": "Tired",
            "Energy Level": 3,
            "Stress Level": 5,
            "Sleep Hours": 4.5,
            "Time Of Day": "Morning",
            "Bean Origin": "Ethiopian",
            "Roast Level": "Dark",
            "Brewing Method": "Espresso",
            "Milk": "No",
            "Sugar": "No"
        }
        score = predict_satisfaction(model, preprocessor, test_input)
        print(f"Test prediction successful. Score: {score:.4f}")
    else:
        main()
