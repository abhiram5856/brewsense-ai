import os
import pickle
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

# Define features as constants to ensure consistency across scripts
NUMERIC_FEATURES = ["Energy Level", "Stress Level", "Sleep Hours"]
CATEGORICAL_FEATURES = [
    "Mood", 
    "Time Of Day", 
    "Bean Origin", 
    "Roast Level", 
    "Brewing Method", 
    "Milk", 
    "Sugar"
]
TARGET_FEATURE = "Satisfaction Score"

def build_preprocessor():
    """
    Constructs an unfitted ColumnTransformer pipeline.
    Standard scales numeric variables and one-hot encodes categorical variables.
    """
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            (
                "cat", 
                OneHotEncoder(sparse_output=False, handle_unknown="ignore"), 
                CATEGORICAL_FEATURES
            )
        ]
    )
    return preprocessor

def save_pipeline(preprocessor, filepath="models/preprocessor.pkl"):
    """
    Saves the fitted preprocessing pipeline to a file using pickle.
    """
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "wb") as f:
        pickle.dump(preprocessor, f)
    print(f"Preprocessing pipeline saved to {filepath}")

def load_pipeline(filepath="models/preprocessor.pkl"):
    """
    Loads a fitted preprocessing pipeline from a file.
    """
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"No preprocessing pipeline found at {filepath}")
    with open(filepath, "rb") as f:
        preprocessor = pickle.load(f)
    return preprocessor

def preprocess_training_data(data_path="data/brewsense_dataset.csv", preprocessor_path="models/preprocessor.pkl"):
    """
    Loads raw dataset, fits the preprocessor, and returns the preprocessed features and targets.
    Also saves the fitted pipeline.
    """
    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Data file not found at {data_path}. Please run generate_dataset.py first.")
        
    df = pd.read_csv(data_path)
    
    # Split features and target
    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET_FEATURE].values
    
    # Initialize and fit-transform
    preprocessor = build_preprocessor()
    X_processed = preprocessor.fit_transform(X)
    
    # Save the fitted pipeline for future inference
    save_pipeline(preprocessor, preprocessor_path)
    
    # Extract feature names for analysis/interpretability
    cat_encoder = preprocessor.named_transformers_["cat"]
    encoded_cols = cat_encoder.get_feature_names_out(CATEGORICAL_FEATURES).tolist()
    feature_names = NUMERIC_FEATURES + encoded_cols
    
    return X_processed, y, feature_names

if __name__ == "__main__":
    print("Testing preprocessing pipeline...")
    try:
        X, y, feature_names = preprocess_training_data()
        print("Preprocessing successful!")
        print(f"Processed shape: {X.shape}")
        print(f"Target shape: {y.shape}")
        print(f"Number of features after encoding: {len(feature_names)}")
        print("Feature Names (First 10):", feature_names[:10])
    except Exception as e:
        print(f"Error during preprocessing check: {e}")
