import os
import sys
import pytest
import pandas as pd
import numpy as np

# Add src/ folder to path for import accessibility
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "src")))

from generate_dataset import generate_brewsense_data
from preprocess import preprocess_training_data, load_pipeline
from recommender import AIBaristaRecommender

def test_dataset_generation():
    """
    Validates the dataset creation logic, shapes, columns, and value ranges.
    """
    df = generate_brewsense_data(num_samples=100)
    
    # Check shape
    assert df.shape == (100, 11)
    
    # Check expected columns
    expected_cols = [
        "Mood", "Energy Level", "Stress Level", "Sleep Hours", 
        "Time Of Day", "Bean Origin", "Roast Level", "Brewing Method", 
        "Milk", "Sugar", "Satisfaction Score"
    ]
    assert list(df.columns) == expected_cols
    
    # Check bounds
    assert df["Satisfaction Score"].min() >= 1.0
    assert df["Satisfaction Score"].max() <= 10.0
    assert df["Energy Level"].between(1, 10).all()
    assert df["Sleep Hours"].between(0.0, 10.0).all()
    assert df.isnull().sum().sum() == 0

def test_preprocessing_pipeline():
    """
    Validates that features are correctly scaled and encoded, 
    and that the preprocessor artifact exists.
    """
    # Create temp dataset for preprocessing check
    df = generate_brewsense_data(num_samples=50)
    temp_data_path = "data/temp_test_dataset.csv"
    temp_prep_path = "models/temp_preprocessor.pkl"
    
    df.to_csv(temp_data_path, index=False)
    
    try:
        X, y, feature_names = preprocess_training_data(
            data_path=temp_data_path,
            preprocessor_path=temp_prep_path
        )
        
        # Verify output formats
        assert isinstance(X, np.ndarray)
        assert isinstance(y, np.ndarray)
        assert X.shape == (50, 28)  # 3 numeric + 25 one-hot columns
        assert y.shape == (50,)
        assert os.path.exists(temp_prep_path)
        
        # Verify loading works
        loaded_prep = load_pipeline(temp_prep_path)
        assert loaded_prep is not None
        
    finally:
        # Clean up temp test files
        if os.path.exists(temp_data_path):
            os.remove(temp_data_path)
        if os.path.exists(temp_prep_path):
            os.remove(temp_prep_path)

def test_recommender():
    """
    Validates that the recommendation engine runs inference successfully 
    and maps user states to valid coffee profiles and flavor ranges.
    """
    # Check that model weights exist before running recommender tests
    if not os.path.exists("models/satisfaction_model.keras") or not os.path.exists("models/flavor_model.keras"):
        pytest.skip("Models not trained yet. Run train.py and flavor_train.py first.")
        
    recommender = AIBaristaRecommender()
    
    sample_state = {
        "Mood": "Tired",
        "Energy Level": 2,
        "Stress Level": 3,
        "Sleep Hours": 3.5,
        "Time Of Day": "Morning"
    }
    
    res = recommender.recommend(sample_state)
    
    # Verify return dictionary keys
    assert "recommended_coffee" in res
    assert "expected_satisfaction" in res
    assert "expected_flavors" in res
    assert "optimal_brewing" in res
    
    # Verify recommended coffee structure
    coffee = res["recommended_coffee"]
    assert coffee["Bean Origin"] in ["Ethiopian", "Colombian", "Brazilian", "Kenyan", "Guatemalan"]
    assert coffee["Roast Level"] in ["Light", "Medium", "Dark"]
    assert coffee["Brewing Method"] in ["Espresso", "Pour Over", "French Press", "Aeropress", "Cold Brew"]
    
    # Verify satisfaction value bounds
    assert 1.0 <= res["expected_satisfaction"] <= 10.0
    
    # Verify flavor note scores bounds
    flavors = res["expected_flavors"]
    for note, score in flavors.items():
        assert 0 <= score <= 100

def test_explainability_layer():
    """
    Validates that the SHAP explainability layer correctly computes feature impacts,
    formats outputs according to target JSON structure, generates textual reasoning,
    and exports plot files.
    """
    if not os.path.exists("models/satisfaction_model.keras"):
        pytest.skip("Satisfaction model not trained yet. Run train.py first.")
        
    import explainability
    
    sample_state = {
        "Mood": "Tired",
        "Energy Level": 3,
        "Stress Level": 4,
        "Sleep Hours": 4.0,
        "Time Of Day": "Morning"
    }
    
    sample_coffee = {
        "Bean Origin": "Brazilian",
        "Roast Level": "Dark",
        "Brewing Method": "Espresso",
        "Milk": "No",
        "Sugar": "No"
    }
    
    # 1. Run explainability
    explanation = explainability.explain_recommendation(sample_state, sample_coffee)
    
    # Check JSON output structure
    assert "top_features" in explanation
    assert len(explanation["top_features"]) > 0
    
    first_feat = explanation["top_features"][0]
    assert "feature" in first_feat
    assert "clean_feature" in first_feat
    assert "impact" in first_feat
    assert isinstance(first_feat["impact"], float)
    
    # 2. Check reasoning generation
    reasoning = explainability.generate_reasoning(explanation)
    assert isinstance(reasoning, str)
    assert "influenced by" in reasoning
    
    # 3. Check plots are generated
    temp_plots_dir = "plots_temp_test"
    try:
        explainability.save_shap_plots(sample_state, sample_coffee, save_dir=temp_plots_dir)
        assert os.path.exists(os.path.join(temp_plots_dir, "shap_bar.png"))
        assert os.path.exists(os.path.join(temp_plots_dir, "shap_summary.png"))
    finally:
        # Clean up
        if os.path.exists(os.path.join(temp_plots_dir, "shap_bar.png")):
            os.remove(os.path.join(temp_plots_dir, "shap_bar.png"))
        if os.path.exists(os.path.join(temp_plots_dir, "shap_summary.png")):
            os.remove(os.path.join(temp_plots_dir, "shap_summary.png"))
        if os.path.exists(temp_plots_dir):
            os.rmdir(temp_plots_dir)

def test_sleep_hygiene_guard():
    """
    Validates that the recommendation engine triggers the Sleep Hygiene Guard
    (warning flag, decaf suggestion) under evening stressed/sleep-deprived states.
    """
    if not os.path.exists("models/satisfaction_model.keras"):
        pytest.skip("Recommender models not trained yet.")

    recommender = AIBaristaRecommender()

    # Case A: Evening + Stressed -> Decaf Warning should be Active
    stressed_evening_state = {
        "Mood": "Stressed",
        "Energy Level": 4,
        "Stress Level": 8,
        "Sleep Hours": 8.0,
        "Time Of Day": "Evening"
    }
    res_stressed = recommender.recommend(stressed_evening_state)
    assert res_stressed["sleep_warning"] is True
    assert res_stressed["decaf_recommended"] is True
    assert res_stressed["recommended_coffee"]["Bean Origin"].startswith("Decaf ")

    # Case B: Morning + Stressed -> Decaf Warning should NOT be Active (caffeine okay in morning)
    stressed_morning_state = {
        "Mood": "Stressed",
        "Energy Level": 4,
        "Stress Level": 8,
        "Sleep Hours": 8.0,
        "Time Of Day": "Morning"
    }
    res_morning = recommender.recommend(stressed_morning_state)
    assert res_morning["sleep_warning"] is False
    assert res_morning["decaf_recommended"] is False
    assert not res_morning["recommended_coffee"]["Bean Origin"].startswith("Decaf ")
