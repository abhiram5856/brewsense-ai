import os
import numpy as np
import pandas as pd

# Set random seed for reproducibility
np.random.seed(42)

def generate_brewsense_data(num_samples=8000):
    """
    Generates a realistic synthetic dataset for coffee satisfaction prediction (V1).
    Applies logic matching human caffeine preferences, sleep states, stress, 
    and coffee brewing properties.
    """
    
    # Define possible categories as specified in the V1 requirements
    moods = ["Focused", "Relaxed", "Happy", "Tired", "Stressed"]
    origins = ["Ethiopian", "Colombian", "Brazilian", "Kenyan", "Guatemalan"]
    roasts = ["Light", "Medium", "Dark"]
    methods = ["Espresso", "Pour Over", "French Press", "Aeropress", "Cold Brew"]
    times = ["Morning", "Afternoon", "Evening"]
    milk_options = ["Yes", "No"]
    sugar_options = ["Yes", "No"]

    # Generate random features
    data = {
        "Mood": np.random.choice(moods, size=num_samples),
        "Energy Level": np.random.randint(1, 11, size=num_samples),
        "Stress Level": np.random.randint(1, 11, size=num_samples),
        "Sleep Hours": np.random.uniform(0.0, 10.0, size=num_samples),
        "Time Of Day": np.random.choice(times, size=num_samples),
        "Bean Origin": np.random.choice(origins, size=num_samples),
        "Roast Level": np.random.choice(roasts, size=num_samples),
        "Brewing Method": np.random.choice(methods, size=num_samples),
        "Milk": np.random.choice(milk_options, size=num_samples),
        "Sugar": np.random.choice(sugar_options, size=num_samples),
    }

    df = pd.DataFrame(data)

    # Calculate realistic Satisfaction Scores (Base score of 6.0)
    scores = np.full(num_samples, 6.0)

    for i in range(num_samples):
        row = df.iloc[i]
        score_mod = 0.0

        # Rule 1: Sleep Deprivation & Energy State
        if row["Sleep Hours"] < 5.0 or row["Energy Level"] < 4:
            # Tired users want punchy caffeine
            if row["Roast Level"] == "Dark" and row["Brewing Method"] in ["Espresso", "Cold Brew"]:
                score_mod += 2.0
            elif row["Roast Level"] == "Light" and row["Brewing Method"] == "French Press":
                score_mod -= 1.5
            if row["Milk"] == "No" and row["Sugar"] == "No":
                score_mod += 0.8  # Prefers straight caffeine
            else:
                score_mod -= 0.4
        elif row["Sleep Hours"] >= 7.5 and row["Energy Level"] >= 7:
            # Rested users appreciate single origins and lighter roasts
            if row["Roast Level"] in ["Light", "Medium"] and row["Brewing Method"] in ["Pour Over", "Aeropress"]:
                score_mod += 1.5
            if row["Bean Origin"] in ["Ethiopian", "Kenyan"] and row["Milk"] == "No":
                score_mod += 1.0  # Appreciating delicate floral/citrus notes

        # Rule 2: Stress State
        if row["Stress Level"] > 7 or row["Mood"] == "Stressed":
            # High stress -> espresso might spike anxiety, comforting milk/sugar helps
            if row["Brewing Method"] == "Espresso" and row["Milk"] == "No":
                score_mod -= 1.8
            elif row["Milk"] == "Yes" or row["Sugar"] == "Yes":
                score_mod += 1.5  # Sweet/creamy comfort drink
            if row["Roast Level"] == "Light":
                score_mod += 0.8  # Less harsh/bitter
        elif row["Mood"] == "Relaxed":
            # Relaxed state goes well with slow brewing methods
            if row["Brewing Method"] in ["French Press", "Pour Over"]:
                score_mod += 1.2
            else:
                score_mod += 0.3

        # Rule 3: Mood specifics
        if row["Mood"] == "Focused":
            # Focus state matches highly concentrated/clean methods
            if row["Brewing Method"] in ["Espresso", "Pour Over"] and row["Sugar"] == "No":
                score_mod += 1.5
        elif row["Mood"] == "Happy":
            score_mod += 0.5  # Overall positive bias
            
        # Rule 4: Time of Day
        if row["Time Of Day"] == "Morning":
            if row["Brewing Method"] in ["Espresso", "Pour Over"]:
                score_mod += 1.0
            if row["Brewing Method"] == "Cold Brew":
                score_mod -= 0.8
        elif row["Time Of Day"] == "Evening":
            # Heavy caffeine in evening is dissatisfying
            if row["Brewing Method"] in ["Espresso", "Cold Brew"] or row["Roast Level"] == "Dark":
                score_mod -= 2.2
            elif row["Milk"] == "Yes":
                score_mod += 0.8  # Mild, comforting evening latte/cappuccino

        # Rule 5: Roast & Origin pairings
        if row["Bean Origin"] in ["Ethiopian", "Kenyan"]:
            # Fruity/Floral beans shine in Light/Medium roast and Pour Over
            if row["Roast Level"] in ["Light", "Medium"] and row["Brewing Method"] == "Pour Over":
                score_mod += 1.2
            elif row["Roast Level"] == "Dark":
                score_mod -= 1.0  # Roast details destroy single-origin flavors
        elif row["Bean Origin"] in ["Brazilian", "Colombian"]:
            # Nutty/Chocolaty beans shine in Medium/Dark roast and Espresso/French Press
            if row["Roast Level"] in ["Medium", "Dark"] and row["Brewing Method"] in ["Espresso", "French Press"]:
                score_mod += 1.0

        scores[i] += score_mod

    # Add Gaussian noise for realistic variance in human preference
    noise = np.random.normal(0, 0.45, size=num_samples)
    scores += noise

    # Clip scores to be strictly between 1.0 and 10.0 (Satisfaction scale)
    scores = np.clip(scores, 1.0, 10.0)
    df["Satisfaction Score"] = np.round(scores, 1)

    return df

if __name__ == "__main__":
    print("Generating BrewSense AI synthetic dataset...")
    df = generate_brewsense_data(num_samples=8000)
    
    # Ensure data directory exists
    os.makedirs("data", exist_ok=True)
    output_path = os.path.join("data", "brewsense_dataset.csv")
    df.to_csv(output_path, index=False)
    
    print(f"Dataset successfully created and saved to {output_path}")
    print(f"Dataset shape: {df.shape}")
    print("\nFirst 5 rows:")
    print(df.head())
    print("\nSatisfaction Score Distribution:")
    print(df["Satisfaction Score"].describe())
