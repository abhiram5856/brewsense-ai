def build_ml_features(nutrition_data, allergens, ingredient_insights):
    features = {
        # Numerical nutrition features
        "calories": nutrition_data.get("calories") or 0,
        "protein": nutrition_data.get("protein") or 0,
        "sodium": nutrition_data.get("sodium") or 0,
        "sugar": nutrition_data.get("sugar") or 0,
        "total_fat": nutrition_data.get("total_fat") or 0,
        "total_carbs": nutrition_data.get("total_carbs") or 0,
        "fiber": nutrition_data.get("fiber") or 0,

        # Counts
        "ingredient_count": len(ingredient_insights),
        "allergen_count": len(allergens),

        # Category flags
        "has_preservative": 0,
        "has_emulsifier": 0,
        "has_artificial_sweetener": 0,
        "has_processed_carbs": 0,
        "has_refined_oil": 0,
        "has_flavor_enhancer": 0,
        "has_artificial_additive": 0,

        # Threshold flags
        "high_sodium_flag": 0,
        "high_sugar_flag": 0,
        "high_calorie_flag": 0
    }

    for insight in ingredient_insights:
        category = insight.get("category", "").lower()

        if "preservative" in category:
            features["has_preservative"] = 1

        if "emulsifier" in category:
            features["has_emulsifier"] = 1

        if "artificial sweetener" in category:
            features["has_artificial_sweetener"] = 1

        if "processed carbohydrate" in category:
            features["has_processed_carbs"] = 1

        if "refined oil" in category:
            features["has_refined_oil"] = 1

        if "flavor enhancer" in category:
            features["has_flavor_enhancer"] = 1

        if "artificial additive" in category:
            features["has_artificial_additive"] = 1

    # Simple heuristic thresholds
    if features["sodium"] > 600:
        features["high_sodium_flag"] = 1

    if features["sugar"] > 15:
        features["high_sugar_flag"] = 1

    if features["calories"] > 300:
        features["high_calorie_flag"] = 1

    return features