import re
from app.services.external_food_service import fetch_openfoodfacts_ingredient_info


# ==========================================
# CURATED INGREDIENT KNOWLEDGE BASE
# ==========================================
INGREDIENT_KNOWLEDGE = {
    "maltodextrin": {
        "category": "Processed carbohydrate",
        "risk": "Moderate",
        "explanation": "A processed carbohydrate that may rapidly raise blood sugar."
    },
    "msg": {
        "category": "Flavor enhancer",
        "risk": "Low to Moderate",
        "explanation": "Enhances flavor. Generally safe in moderation."
    },
    "sodium benzoate": {
        "category": "Preservative",
        "risk": "Moderate",
        "explanation": "Prevents spoilage and extends shelf life."
    },
    "potassium sorbate": {
        "category": "Preservative",
        "risk": "Moderate",
        "explanation": "Used to prevent mold growth."
    },
    "citric acid": {
        "category": "Acidity regulator",
        "risk": "Low",
        "explanation": "Controls acidity and improves shelf stability."
    },
    "soy lecithin": {
        "category": "Emulsifier",
        "risk": "Low",
        "explanation": "Helps ingredients mix smoothly."
    },
    "lecithin": {
        "category": "Emulsifier",
        "risk": "Low",
        "explanation": "Stabilizes food mixtures."
    },
    "xanthan gum": {
        "category": "Thickener",
        "risk": "Low",
        "explanation": "Improves texture and consistency."
    },
    "carrageenan": {
        "category": "Stabilizer",
        "risk": "Moderate",
        "explanation": "Used for texture and shelf stability."
    },
    "aspartame": {
        "category": "Artificial sweetener",
        "risk": "Moderate",
        "explanation": "Low-calorie artificial sweetener."
    },
    "sucralose": {
        "category": "Artificial sweetener",
        "risk": "Moderate",
        "explanation": "Artificial sugar substitute."
    },
    "acesulfame potassium": {
        "category": "Artificial sweetener",
        "risk": "Moderate",
        "explanation": "Non-caloric sweetener."
    },
    "high fructose corn syrup": {
        "category": "Processed sweetener",
        "risk": "High",
        "explanation": "Highly processed sweetener often associated with excess sugar consumption."
    },
    "palm oil": {
        "category": "Refined oil",
        "risk": "Moderate",
        "explanation": "Highly processed oil common in packaged foods."
    },
    "canola oil": {
        "category": "Refined oil",
        "risk": "Low to Moderate",
        "explanation": "Common processed cooking oil."
    },
    "artificial flavor": {
        "category": "Artificial additive",
        "risk": "Moderate",
        "explanation": "Synthetic flavor compounds."
    },
    "artificial colors": {
        "category": "Color additive",
        "risk": "Moderate",
        "explanation": "Synthetic food coloring."
    },
    "red 40": {
        "category": "Synthetic dye",
        "risk": "Moderate",
        "explanation": "Artificial food color."
    },
    "yellow 5": {
        "category": "Synthetic dye",
        "risk": "Moderate",
        "explanation": "Artificial coloring agent."
    }
}


# ==========================================
# OCR CORRECTIONS
# ==========================================
OCR_CORRECTIONS = {
    "alorios": "calories",
    "sod1um": "sodium",
    "suqar": "sugar",
    "proteln": "protein",
    "labcl": "label",
    "fond": "food",
    "0f": "of"
}


# ==========================================
# FILTER OCR
# ==========================================
def filter_low_confidence(ocr_results, threshold=0.30):
    filtered = []

    for item in ocr_results:
        if item["confidence"] >= threshold:
            filtered.append(item["text"])

    return filtered


# ==========================================
# NORMALIZATION
# ==========================================
def normalize_text(texts):
    cleaned = []

    for text in texts:
        text = text.lower()

        for wrong, correct in OCR_CORRECTIONS.items():
            text = text.replace(wrong, correct)

        text = re.sub(r'[^a-zA-Z0-9,\s:]', '', text)
        text = re.sub(r'\s+', ' ', text)

        cleaned.append(text.strip())

    return " ".join(cleaned)


# ==========================================
# NUTRITION EXTRACTION
# ==========================================
def extract_nutrition_entities(cleaned_text):
    nutrition_data = {
        "calories": None,
        "protein": None,
        "sodium": None,
        "sugar": None,
        "added_sugars": None,
        "total_fat": None,
        "total_carbs": None,
        "fiber": None
    }

    patterns = {
        "calories": r'(?:calories|energy)\s*:?\s*(\d+(?:\.\d+)?)',
        "protein": r'protein\s*:?\s*(\d+(?:\.\d+)?)\s*g?',
        "sodium": r'sodium\s*:?\s*(\d+(?:\.\d+)?)\s*(mg|g)?',
        "sugar": r'(?:sugar|total sugars)\s*:?\s*(\d+(?:\.\d+)?)\s*g?',
        "added_sugars": r'(?:added sugars|incl\s*added sugars|includes\s*added sugars|incl\s*\d+\s*g\s*added sugars)\s*:?\s*(\d+(?:\.\d+)?)\s*g?',
        "total_fat": r'(?:fat|total fat)\s*:?\s*(\d+(?:\.\d+)?)\s*g?',
        "total_carbs": r'(?:carbs|carbohydrates|total carbs)\s*:?\s*(\d+(?:\.\d+)?)\s*g?',
        "fiber": r'(?:fiber|dietary fiber)\s*:?\s*(\d+(?:\.\d+)?)\s*g?'
    }

    for key, pattern in patterns.items():
        match = re.search(pattern, cleaned_text)

        if match:
            value = float(match.group(1))

            if key == "sodium":
                unit = match.group(2)

                if unit == "g":
                    value *= 1000

            nutrition_data[key] = value

    return nutrition_data

# ==========================================
# INGREDIENT EXTRACTION
# ==========================================
def extract_ingredients(cleaned_text):
    match = re.search(r'ingredients\s*:?\s*(.*)', cleaned_text)

    if not match:
        return []

    ingredients_text = match.group(1)

    return [
        ingredient.strip()
        for ingredient in ingredients_text.split(',')
        if ingredient.strip()
    ]


# ==========================================
# ALLERGEN EXTRACTION
# ==========================================
def extract_allergens(cleaned_text):
    allergens = []

    allergen_keywords = [
        "milk",
        "soy",
        "peanut",
        "tree nuts",
        "wheat",
        "egg"
    ]

    for allergen in allergen_keywords:
        if allergen in cleaned_text:
            allergens.append(allergen)

    return allergens


# ==========================================
# HYBRID INGREDIENT INTELLIGENCE
# ==========================================
def get_ingredient_insights(ingredients):
    insights = []

    for ingredient in ingredients:
        key = ingredient.lower()

        if key in INGREDIENT_KNOWLEDGE:
            insights.append({
                "ingredient": ingredient,
                **INGREDIENT_KNOWLEDGE[key]
            })

        else:
            fallback = fetch_openfoodfacts_ingredient_info(ingredient)

            if fallback:
                insights.append({
                    "ingredient": ingredient,
                    "category": "External lookup",
                    "risk": "Unknown",
                    "explanation": fallback
                })

    return insights