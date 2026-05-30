import os
# Suppress TensorFlow logging warnings for clean CLI experience
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import sys
import pandas as pd
import numpy as np
import tensorflow as tf
import pickle

from predict import load_inference_artifacts as load_v1_artifacts
from flavor_predict import load_flavor_artifacts as load_v2_artifacts

# Valid categories for search space
ORIGINS = ["Ethiopian", "Colombian", "Brazilian", "Kenyan", "Guatemalan"]
ROASTS = ["Light", "Medium", "Dark"]
METHODS = ["Espresso", "Pour Over", "French Press", "Aeropress", "Cold Brew"]
MILK_OPTS = ["Yes", "No"]
SUGAR_OPTS = ["Yes", "No"]

def get_optimal_brewing_parameters(origin, method):
    """
    Coffee Science Helper: Maps recommended coffee configurations to typical 
    optimal brewing inputs (Altitude, Processing, Temp, Grind) for the V2 flavor model.
    """
    # 1. Processing method typical for origin
    if origin in ["Ethiopian", "Kenyan"]:
        processing = "Washed"
        altitude = 1800  # High altitude typical for East African coffees
    elif origin == "Brazilian":
        processing = "Natural"
        altitude = 1100  # Lower altitude typical for Brazil
    elif origin == "Colombian":
        processing = "Honey"
        altitude = 1500
    else:  # Guatemalan
        processing = "Washed"
        altitude = 1400

    # 2. Temperature and Grind size standard for the brewing method
    if method == "Espresso":
        temp = 93.0
        grind = "Fine"
    elif method == "Pour Over":
        temp = 92.0
        grind = "Medium"
    elif method == "French Press":
        temp = 95.0
        grind = "Coarse"
    elif method == "Aeropress":
        temp = 90.0
        grind = "Medium-Coarse"
    else:  # Cold Brew
        temp = 85.0  # Cold water extraction default (modeled at low-temp end)
        grind = "Coarse"

    return {
        "Altitude": altitude,
        "Processing Method": processing,
        "Water Temperature": temp,
        "Grind Size": grind
    }

class AIBaristaRecommender:
    def __init__(self):
        print("Initializing AI Barista Recommendation Engine...")
        # Load V1 models
        self.v1_model, self.v1_prep = load_v1_artifacts()
        # Load V2 models
        self.v2_model, self.v2_prep = load_v2_artifacts()
        print("All models successfully loaded!")

    def recommend(self, user_state):
        """
        user_state: dict with keys: Mood, Energy Level, Stress Level, Sleep Hours, Time Of Day
        """
        # Step 1: Generate Candidate Search Space (300 configurations)
        candidates = []
        for origin in ORIGINS:
            for roast in ROASTS:
                for method in METHODS:
                    for milk in MILK_OPTS:
                        for sugar in SUGAR_OPTS:
                            candidates.append({
                                "Bean Origin": origin,
                                "Roast Level": roast,
                                "Brewing Method": method,
                                "Milk": milk,
                                "Sugar": sugar
                            })
        
        candidates_df = pd.DataFrame(candidates)
        
        # Step 2: Replicate user state for all candidate coffee combinations
        for key, val in user_state.items():
            candidates_df[key] = val
            
        # Step 3: Run Satisfaction Predictions (V1 Model)
        # Reorder columns to match preprocessing pipeline expectations
        v1_input_order = [
            "Energy Level", "Stress Level", "Sleep Hours", 
            "Mood", "Time Of Day", "Bean Origin", "Roast Level", "Brewing Method", "Milk", "Sugar"
        ]
        X_v1 = candidates_df[v1_input_order]
        X_v1_processed = self.v1_prep.transform(X_v1)
        
        satisfaction_preds = self.v1_model.predict(X_v1_processed, verbose=0).flatten()
        candidates_df["Expected Satisfaction"] = satisfaction_preds
        
        # Step 4: Pick the coffee configuration with the highest expected satisfaction
        best_idx = candidates_df["Expected Satisfaction"].idxmax()
        best_rec = candidates_df.iloc[best_idx]
        
        # Step 5: Map recommended coffee to V2 flavor inputs and run flavor model
        flavor_params = get_optimal_brewing_parameters(
            best_rec["Bean Origin"], best_rec["Brewing Method"]
        )
        
        flavor_input = {
            "Bean Origin": best_rec["Bean Origin"],
            "Altitude": flavor_params["Altitude"],
            "Processing Method": flavor_params["Processing Method"],
            "Roast Level": best_rec["Roast Level"],
            "Brewing Method": best_rec["Brewing Method"],
            "Water Temperature": flavor_params["Water Temperature"],
            "Grind Size": flavor_params["Grind Size"]
        }
        
        flavor_input_df = pd.DataFrame([flavor_input])
        X_v2_processed = self.v2_prep.transform(flavor_input_df)
        flavor_preds = self.v2_model.predict(X_v2_processed, verbose=0)[0]
        flavor_preds = np.clip(flavor_preds, 0.0, 100.0)
        
        flavor_notes = {
            "Chocolate": int(round(flavor_preds[0])),
            "Nutty": int(round(flavor_preds[1])),
            "Caramel": int(round(flavor_preds[2])),
            "Floral": int(round(flavor_preds[3])),
            "Fruity": int(round(flavor_preds[4])),
            "Citrus": int(round(flavor_preds[5]))
        }
        
        # Check sleep hygiene guard conditions (Evening + Stressed/Sleep-deprived)
        sleep_warning = False
        decaf_recommended = False
        if user_state["Time Of Day"] == "Evening" and (user_state["Stress Level"] > 7 or user_state["Sleep Hours"] < 5.0):
            sleep_warning = True
            decaf_recommended = True

        return {
            "recommended_coffee": {
                "Bean Origin": f"Decaf {best_rec['Bean Origin']}" if decaf_recommended else best_rec["Bean Origin"],
                "Roast Level": best_rec["Roast Level"],
                "Brewing Method": best_rec["Brewing Method"],
                "Milk": best_rec["Milk"],
                "Sugar": best_rec["Sugar"]
            },
            "expected_satisfaction": float(round(np.clip(best_rec["Expected Satisfaction"], 1.0, 10.0), 1)),
            "expected_flavors": flavor_notes,
            "optimal_brewing": flavor_params,
            "sleep_warning": sleep_warning,
            "decaf_recommended": decaf_recommended
        }

def print_recommendation_card(user_state, result):
    """
    Format recommendation as a premium terminal card.
    """
    coffee = result["recommended_coffee"]
    flavors = result["expected_flavors"]
    brew = result["optimal_brewing"]
    
    print("\n" + "="*50)
    print("        AI BARISTA PERSONAL RECOMMENDATION")
    print("="*50)
    print("  [USER STATE]")
    print(f"    Mood      : {user_state['Mood']}")
    print(f"    Time      : {user_state['Time Of Day']}")
    print(f"    Sleep     : {user_state['Sleep Hours']} hrs")
    print(f"    Energy    : {user_state['Energy Level']}/10 | Stress: {user_state['Stress Level']}/10")
    print("-"*50)
    print("  [RECOMMENDED BREW]")
    print(f"    Bean Origin   : {coffee['Bean Origin']}")
    print(f"    Roast Level   : {coffee['Roast Level']}")
    print(f"    Brew Method   : {coffee['Brewing Method']}")
    print(f"    Add Milk?     : {coffee['Milk']}")
    print(f"    Add Sugar?    : {coffee['Sugar']}")
    print("-"*50)
    print(f"  [EXPECTED SATISFACTION SCORE: {result['expected_satisfaction']:.1f}/10]")
    print("-"*50)
    print("  [EXPECTED FLAVOR PROFILE]")
    for flavor, score in flavors.items():
        bar_len = int(score // 10)
        bar = "#" * bar_len + "-" * (10 - bar_len)
        print(f"    {flavor:11}: [{bar}] {score}/100")
    print("-"*50)
    print("  [BARISTA BREWING GUIDE]")
    print(f"    Use fine-tuned parameters for this bean:")
    print(f"    - Grind Size: {brew['Grind Size']}")
    print(f"    - Water Temp: {brew['Water Temperature']} C")
    print(f"    - Processing: {brew['Processing Method']}")
    print("="*50 + "\n")

def main():
    try:
        recommender = AIBaristaRecommender()
    except Exception as e:
        print(f"Error loading models: {e}")
        sys.exit(1)
        
    print("\n" + "="*50)
    print("    BrewSense AI - AI Barista Recommendation")
    print("="*50)
    
    # In interactive CLI, prompt for User State
    from predict import get_choice_input, get_numeric_input, VALID_MOODS, VALID_TIMES
    
    mood = get_choice_input("How are you feeling right now (Mood)?", VALID_MOODS)
    energy = get_numeric_input("What is your Energy Level?", 1, 10)
    stress = get_numeric_input("What is your Stress Level?", 1, 10)
    sleep = get_numeric_input("How many hours did you sleep last night?", 0, 10, is_float=True)
    time_of_day = get_choice_input("What time of day is it?", VALID_TIMES)
    
    user_state = {
        "Mood": mood,
        "Energy Level": energy,
        "Stress Level": stress,
        "Sleep Hours": sleep,
        "Time Of Day": time_of_day
    }
    
    print("\nRunning recommendation engine (evaluating 300 coffee profiles)...")
    res = recommender.recommend(user_state)
    print_recommendation_card(user_state, res)

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        # Programmatic test verification
        recommender = AIBaristaRecommender()
        
        # Test Case 1: Tired User, Morning
        test_state_1 = {
            "Mood": "Tired",
            "Energy Level": 3,
            "Stress Level": 4,
            "Sleep Hours": 4.0,
            "Time Of Day": "Morning"
        }
        res_1 = recommender.recommend(test_state_1)
        print("\n=== Programmatic Recommendation Test 1 (Tired Morning) ===")
        print_recommendation_card(test_state_1, res_1)
        
        # Test Case 2: Stressed User, Evening
        test_state_2 = {
            "Mood": "Stressed",
            "Energy Level": 5,
            "Stress Level": 8,
            "Sleep Hours": 8.0,
            "Time Of Day": "Evening"
        }
        res_2 = recommender.recommend(test_state_2)
        print("\n=== Programmatic Recommendation Test 2 (Stressed Evening) ===")
        print_recommendation_card(test_state_2, res_2)
    else:
        main()
