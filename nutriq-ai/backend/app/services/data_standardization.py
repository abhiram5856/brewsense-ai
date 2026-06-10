import re


def extract_serving_info(cleaned_text):
    serving_patterns = [
        r'serving size\s*:?\s*(\d+(?:\.\d+)?)\s*(g|ml)',
        r'per serving\s*:?\s*(\d+(?:\.\d+)?)\s*(g|ml)',
        r'portion size\s*:?\s*(\d+(?:\.\d+)?)\s*(g|ml)'
    ]

    for pattern in serving_patterns:
        match = re.search(pattern, cleaned_text)

        if match:
            return {
                "serving_size": float(match.group(1)),
                "unit": match.group(2),
                "reference": "serving"
            }

    if "per 100g" in cleaned_text:
        return {
            "serving_size": 100,
            "unit": "g",
            "reference": "100g"
        }

    if "per 100ml" in cleaned_text:
        return {
            "serving_size": 100,
            "unit": "ml",
            "reference": "100ml"
        }

    return {
        "serving_size": None,
        "unit": None,
        "reference": "unknown"
    }


def normalize_to_100g(nutrition_data, serving_info):
    if serving_info["reference"] in ["100g", "100ml"]:
        return nutrition_data

    serving_size = serving_info["serving_size"]

    if not serving_size:
        return nutrition_data

    normalized = {}

    for key, value in nutrition_data.items():
        if value is None:
            normalized[key] = None
            continue

        normalized[key] = round((value / serving_size) * 100, 2)

    return normalized


def validate_nutrition_data(nutrition_data):
    populated = sum(
        1 for value in nutrition_data.values()
        if value is not None
    )

    if populated < 3:
        return {
            "is_valid": False,
            "message": "Insufficient nutritional data extracted for reliable analysis."
        }

    return {
        "is_valid": True,
        "message": "Nutrition data sufficient."
    }


def assess_ocr_confidence(ocr_results):
    if not ocr_results:
        return {
            "warning": True,
            "message": "No OCR data detected."
        }

    avg_confidence = sum(
        item["confidence"] for item in ocr_results
    ) / len(ocr_results)

    if avg_confidence < 0.5:
        return {
            "warning": True,
            "message": "OCR confidence is low. Results may be inaccurate."
        }

    return {
        "warning": False,
        "message": "OCR confidence acceptable."
    }