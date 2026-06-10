import pandas as pd
import joblib
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, accuracy_score

import os

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_PATH = os.path.join(SCRIPT_DIR, "../datasets/en.openfoodfacts.org.products.csv.gz")

USE_COLUMNS = [
    "nutriscore_grade",
    "energy-kcal_100g",
    "sugars_100g",
    "sodium_100g",
    "proteins_100g",
    "fat_100g",
    "carbohydrates_100g",
    "fiber_100g"
]


def map_risk(nutriscore):
    if nutriscore in ["a", "b"]:
        return "Low Risk"
    elif nutriscore == "c":
        return "Moderate Risk"
    elif nutriscore in ["d", "e"]:
        return "High Risk"
    return None


print("Loading dataset...")

df = pd.read_csv(
    DATASET_PATH,
    compression="gzip",
    sep="\t",
    usecols=USE_COLUMNS,
    on_bad_lines="skip",
    nrows=100000
)

print("Original rows:", len(df))

df = df.dropna()

print("Rows after cleanup:", len(df))

df["risk_label"] = df["nutriscore_grade"].apply(map_risk)

df = df.dropna(subset=["risk_label"])

X = df[
    [
        "energy-kcal_100g",
        "sugars_100g",
        "sodium_100g",
        "proteins_100g",
        "fat_100g",
        "carbohydrates_100g",
        "fiber_100g"
    ]
]

y = df["risk_label"]

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y
)

model = RandomForestClassifier(
    n_estimators=300,
    random_state=42,
    n_jobs=-1
)

print("Training model...")
model.fit(X_train, y_train)

preds = model.predict(X_test)

print("Accuracy:", accuracy_score(y_test, preds))
print(classification_report(y_test, preds))

joblib.dump(model, "nutriq_risk_model.pkl")

print("Model saved.")