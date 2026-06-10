import os
import joblib
import pandas as pd

# Define paths to load the pre-trained Random Forest model
current_dir = os.path.dirname(os.path.abspath(__file__))
model_paths = [
    os.path.abspath(os.path.join(current_dir, "../../../models/nutriq_risk_model.pkl")),
    os.path.abspath("models/nutriq_risk_model.pkl"),
    os.path.abspath("../models/nutriq_risk_model.pkl")
]

model = None
for path in model_paths:
    if os.path.exists(path):
        try:
            model = joblib.load(path)
            print(f"Successfully loaded Random Forest model from: {path}")
            break
        except Exception as e:
            print(f"Failed to load model from {path}: {e}")

if model is None:
    print("Warning: Random Forest model file 'nutriq_risk_model.pkl' could not be found or loaded.")


def predict_risk(normalized_nutrition: dict) -> dict:
    """
    Predicts the safety risk category (Low Risk, Moderate Risk, High Risk) of a food product
    using the pre-trained Random Forest classifier.
    
    Parameters:
        normalized_nutrition (dict): Dictionary of normalized nutrients per 100g.
            Expected keys: 'calories', 'sugar', 'sodium', 'protein', 'total_fat', 'total_carbs', 'fiber'
            
    Returns:
        dict: A dictionary containing:
            - risk_label (str): Predicted risk ('Low Risk', 'Moderate Risk', 'High Risk')
            - confidence (float): Prediction confidence score (0.0 to 1.0)
            - probabilities (dict): Mapping of risk category names to their predicted probability
    """
    fallback = {
        "risk_label": "Moderate Risk",
        "confidence": 0.5,
        "probabilities": {
            "High Risk": 0.33,
            "Moderate Risk": 0.34,
            "Low Risk": 0.33
        }
    }
    
    if model is None:
        return fallback

    try:
        # Extract nutrition data, default to 0.0 if missing
        calories = normalized_nutrition.get("calories") or 0.0
        sugar = normalized_nutrition.get("sugar") or 0.0
        # Convert sodium from milligrams (milligrams per 100g) to grams (grams per 100g)
        # to match the dataset unit used during training of the Random Forest model.
        sodium_g = (normalized_nutrition.get("sodium") or 0.0) / 1000.0
        protein = normalized_nutrition.get("protein") or 0.0
        fat = normalized_nutrition.get("total_fat") or 0.0
        carbs = normalized_nutrition.get("total_carbs") or 0.0
        fiber = normalized_nutrition.get("fiber") or 0.0

        # Construct DataFrame matching the features order and names used during training:
        # ["energy-kcal_100g", "sugars_100g", "sodium_100g", "proteins_100g", "fat_100g", "carbohydrates_100g", "fiber_100g"]
        feature_df = pd.DataFrame([{
            "energy-kcal_100g": calories,
            "sugars_100g": sugar,
            "sodium_100g": sodium_g,
            "proteins_100g": protein,
            "fat_100g": fat,
            "carbohydrates_100g": carbs,
            "fiber_100g": fiber
        }])

        # Predict risk label
        prediction = model.predict(feature_df)[0]
        
        # Get probability distributions
        probabilities = model.predict_proba(feature_df)[0]
        
        # Build mapping for probability distributions
        prob_dict = {}
        for class_label, prob in zip(model.classes_, probabilities):
            prob_dict[class_label] = float(prob)
            
        confidence = prob_dict.get(prediction, 0.0)

        return {
            "risk_label": prediction,
            "confidence": confidence,
            "probabilities": prob_dict
        }

    except Exception as e:
        print(f"Prediction failed with error: {e}")
        return fallback
