import os
import pickle
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import tensorflow as tf
import shap

# Global cached artifacts
_EXPLAINER = None
_FEATURE_NAMES = None
_PREPROCESSOR = None
_MODEL = None

def get_clean_feature_name(raw_name):
    """
    Transforms raw encoded feature names (like 'Mood_Focused' or 'Roast Level_Dark')
    into clean, presentation-ready strings.
    """
    clean_map = {
        "Energy Level": "Energy Level",
        "Stress Level": "Stress Level",
        "Sleep Hours": "Sleep Hours",
        "Mood_Focused": "Focused Mood",
        "Mood_Relaxed": "Relaxed Mood",
        "Mood_Happy": "Happy Mood",
        "Mood_Tired": "Tired Mood",
        "Mood_Stressed": "Stressed Mood",
        "Time Of Day_Morning": "Morning Time",
        "Time Of Day_Afternoon": "Afternoon Time",
        "Time Of Day_Evening": "Evening Time",
        "Bean Origin_Ethiopian": "Ethiopian Origin",
        "Bean Origin_Colombian": "Colombian Origin",
        "Bean Origin_Brazilian": "Brazilian Origin",
        "Bean Origin_Kenyan": "Kenyan Origin",
        "Bean Origin_Guatemalan": "Guatemalan Origin",
        "Roast Level_Light": "Light Roast",
        "Roast Level_Medium": "Medium Roast",
        "Roast Level_Dark": "Dark Roast",
        "Brewing Method_Espresso": "Espresso Method",
        "Brewing Method_Pour Over": "Pour Over Method",
        "Brewing Method_French Press": "French Press Method",
        "Brewing Method_Aeropress": "Aeropress Method",
        "Brewing Method_Cold Brew": "Cold Brew Method",
        "Milk_Yes": "Milk Added",
        "Milk_No": "No Milk",
        "Sugar_Yes": "Sugar Added",
        "Sugar_No": "No Sugar"
    }
    return clean_map.get(raw_name, raw_name)

def init_explainability_engine(model_path="models/satisfaction_model.keras", preprocessor_path="models/preprocessor.pkl", data_path="data/brewsense_dataset.csv"):
    """
    Initializes and caches the Keras model, Preprocessor, and SHAP KernelExplainer.
    Uses 100 samples from the dataset as the reference background distribution.
    """
    global _EXPLAINER, _FEATURE_NAMES, _PREPROCESSOR, _MODEL
    
    if _EXPLAINER is not None:
        return _MODEL, _PREPROCESSOR, _EXPLAINER, _FEATURE_NAMES
        
    if not os.path.exists(model_path) or not os.path.exists(preprocessor_path) or not os.path.exists(data_path):
        raise FileNotFoundError("Satisfaction model, preprocessor, or training data missing. Train V1 first.")
        
    # 1. Load Model and Preprocessor
    _MODEL = tf.keras.models.load_model(model_path)
    with open(preprocessor_path, "rb") as f:
        _PREPROCESSOR = pickle.load(f)
        
    # 2. Extract feature names
    from preprocess import NUMERIC_FEATURES, CATEGORICAL_FEATURES
    cat_encoder = _PREPROCESSOR.named_transformers_["cat"]
    encoded_cols = cat_encoder.get_feature_names_out(CATEGORICAL_FEATURES).tolist()
    _FEATURE_NAMES = NUMERIC_FEATURES + encoded_cols
    
    # 3. Load background dataset and preprocess it
    df = pd.read_csv(data_path)
    X_raw = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    X_processed = _PREPROCESSOR.transform(X_raw)
    
    # Summarize background dataset using SHAP kmeans to 10 centroids for instant execution
    background_sample = shap.kmeans(X_processed, 10)
    
    # 4. Wrap Keras model predict to return flattened results
    def predict_fn(x):
        return _MODEL.predict(x, verbose=0).flatten()
        
    # 5. Initialize the KernelExplainer
    _EXPLAINER = shap.KernelExplainer(predict_fn, background_sample)
    
    return _MODEL, _PREPROCESSOR, _EXPLAINER, _FEATURE_NAMES

def explain_recommendation(user_state, recommended_coffee):
    """
    Calculates SHAP values for the recommended coffee configuration under the current user state.
    Returns ranked feature importances in structured format.
    """
    model, preprocessor, explainer, feature_names = init_explainability_engine()
    
    # 1. Combine inputs into a single-row DataFrame
    input_dict = {**user_state, **recommended_coffee}
    df_input = pd.DataFrame([input_dict])
    
    # Match V1 feature order
    v1_input_order = [
        "Energy Level", "Stress Level", "Sleep Hours", 
        "Mood", "Time Of Day", "Bean Origin", "Roast Level", "Brewing Method", "Milk", "Sugar"
    ]
    df_input = df_input[v1_input_order]
    
    # Preprocess
    X_inst = preprocessor.transform(df_input)
    
    # 2. Run SHAP computation (pin nsamples to 200 for sub-second execution speeds)
    shap_vals = explainer.shap_values(X_inst, nsamples=200, silent=True)
    if isinstance(shap_vals, list):
        shap_vals = shap_vals[0]
        
    shap_row = shap_vals[0]  # First instance (shape: 28,)
    
    # 3. Map to feature names and sort by impact
    raw_features_impact = []
    for idx, name in enumerate(feature_names):
        # We only keep active features (value != 0 in one-hot or numerical features)
        if X_inst[0, idx] != 0:
            raw_features_impact.append({
                "feature": name,
                "clean_feature": get_clean_feature_name(name),
                "impact": float(shap_row[idx])
            })
            
    # Sort by absolute impact descending
    raw_features_impact.sort(key=lambda x: abs(x["impact"]), reverse=True)
    
    return {
        "top_features": [
            {
                "feature": item["feature"],
                "clean_feature": item["clean_feature"],
                "impact": round(item["impact"], 3)
            } for item in raw_features_impact[:6]  # Return top 6 active features
        ],
        "all_shap": shap_row,
        "instance_vector": X_inst[0],
        "base_value": float(explainer.expected_value)
    }

def generate_reasoning(shap_data):
    """
    Generates a natural language explanation of the recommendation based on top SHAP features.
    """
    top_feats = shap_data["top_features"]
    
    positive_drivers = [f for f in top_feats if f["impact"] > 0.05][:3]
    negative_drivers = [f for f in top_feats if f["impact"] < -0.05][:2]
    
    pos_desc = ", ".join([f"{f['clean_feature']} (impact: +{f['impact']:.2f})" for f in positive_drivers])
    neg_desc = ", ".join([f"{f['clean_feature']} (impact: {f['impact']:.2f})" for f in negative_drivers])
    
    reasoning = "Your recommendation was primarily influenced by "
    if positive_drivers:
        reasoning += f"positive drivers such as {pos_desc}."
    else:
        reasoning += "general preference alignment."
        
    if negative_drivers:
        reasoning += f" In contrast, satisfaction was slightly dampening due to {neg_desc}."
        
    reasoning += " Historical patterns suggest these variables strongly increase predicted satisfaction."
    return reasoning

def save_shap_plots(user_state, recommended_coffee, save_dir="plots"):
    """
    Generates and saves the SHAP bar and waterfall summary plots.
    """
    os.makedirs(save_dir, exist_ok=True)
    
    # Get SHAP values
    shap_data = explain_recommendation(user_state, recommended_coffee)
    top_feats = shap_data["top_features"]
    
    # 1. Generate SHAP Bar Chart
    plt.figure(figsize=(7, 4.5))
    features = [f["clean_feature"] for f in top_feats][::-1]
    impacts = [f["impact"] for f in top_feats][::-1]
    
    # Copper-themed color assignments
    colors = ["#B87333" if x >= 0 else "#455A64" for x in impacts]
    
    plt.barh(features, impacts, color=colors, height=0.6)
    plt.axvline(0, color="grey", linestyle="-", linewidth=0.8)
    plt.title("SHAP Feature Importance (Satisfaction Impact)", fontsize=12, fontweight="bold", pad=15)
    plt.xlabel("Satisfaction Impact (+/- Score Units)")
    plt.grid(axis="x", linestyle="--", alpha=0.5)
    plt.tight_layout()
    bar_path = os.path.join(save_dir, "shap_bar.png")
    plt.savefig(bar_path, dpi=150)
    plt.close()
    
    # 2. Generate SHAP Waterfall/Summary Chart
    # Shows how base value is transformed into final predicted value
    base_val = shap_data["base_value"]
    predicted_val = base_val + sum([f["impact"] for f in top_feats])
    
    plt.figure(figsize=(8, 5))
    x_coords = [base_val]
    current = base_val
    for f in top_feats:
        current += f["impact"]
        x_coords.append(current)
        
    y_labels = ["Base Value"] + [f["clean_feature"] for f in top_feats]
    
    # Draw horizontal steps representing feature additions
    for idx in range(len(top_feats)):
        start = x_coords[idx]
        end = x_coords[idx+1]
        y = len(top_feats) - idx
        color = "#B87333" if end >= start else "#455A64"
        plt.plot([start, end], [y, y], color=color, linewidth=5, solid_capstyle="round")
        # Draw connector lines
        if idx < len(top_feats) - 1:
            plt.plot([end, end], [y, y - 1], color="grey", linestyle=":", linewidth=1)
            
    # Add indicators for start and finish
    plt.axvline(base_val, color="#78909C", linestyle="--", alpha=0.8, label=f"Base: {base_val:.2f}")
    plt.axvline(current, color="#B87333", linestyle="-.", alpha=0.8, label=f"Prediction: {current:.2f}")
    
    plt.yticks(range(len(top_feats) + 1), y_labels[::-1])
    plt.title("SHAP Satisfaction Prediction Journey", fontsize=12, fontweight="bold", pad=15)
    plt.xlabel("Satisfaction Score Journey")
    plt.legend()
    plt.grid(axis="x", linestyle="--", alpha=0.3)
    plt.tight_layout()
    summary_path = os.path.join(save_dir, "shap_summary.png")
    plt.savefig(summary_path, dpi=150)
    plt.close()
    
    print(f"SHAP plots successfully saved to {save_dir}/")

if __name__ == "__main__":
    # Programmatic test of explainability
    print("Testing SHAP explainability module...")
    user_state = {
        "Mood": "Tired",
        "Energy Level": 3,
        "Stress Level": 4,
        "Sleep Hours": 4.0,
        "Time Of Day": "Morning"
    }
    coffee = {
        "Bean Origin": "Brazilian",
        "Roast Level": "Dark",
        "Brewing Method": "Espresso",
        "Milk": "No",
        "Sugar": "No"
    }
    
    try:
        explanation = explain_recommendation(user_state, coffee)
        print("\nSHAP Top Features JSON Output:")
        print({
            "top_features": [
                {"feature": f["feature"], "impact": f["impact"]} for f in explanation["top_features"][:3]
            ]
        })
        
        reasoning = generate_reasoning(explanation)
        print("\nNatural Language Reasoning:")
        print(reasoning)
        
        save_shap_plots(user_state, coffee)
        print("Explainability test completed successfully!")
    except Exception as e:
        print(f"Error testing SHAP: {e}")
