import unittest
from app.services.nlp_service import (
    normalize_text,
    filter_low_confidence,
    extract_nutrition_entities,
    extract_ingredients,
    extract_allergens
)
from app.services.data_standardization import (
    extract_serving_info,
    normalize_to_100g,
    validate_nutrition_data
)
from app.services.ml_service import predict_risk
from app.services.rag_service import retrieve_guidelines


class TestNLPService(unittest.TestCase):
    def test_normalize_text(self):
        dirty = ["Calories 120 kcal", "sod1um: 200mg", "suqar 5g"]
        cleaned = normalize_text(dirty)
        self.assertIn("calories 120 kcal", cleaned)
        self.assertIn("sodium: 200mg", cleaned)
        self.assertIn("sugar 5g", cleaned)

    def test_filter_low_confidence(self):
        ocr_results = [
            {"text": "high confidence", "confidence": 0.9},
            {"text": "low confidence", "confidence": 0.1}
        ]
        filtered = filter_low_confidence(ocr_results, threshold=0.5)
        self.assertEqual(filtered, ["high confidence"])

    def test_extract_nutrition_entities(self):
        text = "calories: 250 protein: 12g sodium: 450mg sugar: 18g total fat: 8g total carbs: 30g fiber: 4g"
        entities = extract_nutrition_entities(text)
        self.assertEqual(entities["calories"], 250.0)
        self.assertEqual(entities["protein"], 12.0)
        self.assertEqual(entities["sodium"], 450.0)
        self.assertEqual(entities["sugar"], 18.0)
        self.assertEqual(entities["total_fat"], 8.0)
        self.assertEqual(entities["total_carbs"], 30.0)
        self.assertEqual(entities["fiber"], 4.0)

    def test_extract_ingredients(self):
        text = "ingredients: wheat flour, palm oil, salt, MSG, maltodextrin"
        ingredients = extract_ingredients(text)
        self.assertEqual(ingredients, ["wheat flour", "palm oil", "salt", "MSG", "maltodextrin"])

    def test_extract_allergens(self):
        text = "this product contains wheat and soy lecithin."
        allergens = extract_allergens(text)
        self.assertIn("wheat", allergens)
        self.assertIn("soy", allergens)
        self.assertNotIn("milk", allergens)


class TestDataStandardization(unittest.TestCase):
    def test_extract_serving_info(self):
        # Serving size pattern
        text1 = "serving size: 50g"
        info1 = extract_serving_info(text1)
        self.assertEqual(info1["serving_size"], 50.0)
        self.assertEqual(info1["unit"], "g")
        self.assertEqual(info1["reference"], "serving")

        # Per 100g pattern
        text2 = "values per 100ml of product"
        info2 = extract_serving_info(text2)
        self.assertEqual(info2["serving_size"], 100.0)
        self.assertEqual(info2["unit"], "ml")
        self.assertEqual(info2["reference"], "100ml")

    def test_normalize_to_100g(self):
        nutrition = {
            "calories": 150.0,
            "sugar": 5.0,
            "sodium": 200.0
        }
        serving_info = {
            "serving_size": 50.0,
            "unit": "g",
            "reference": "serving"
        }
        normalized = normalize_to_100g(nutrition, serving_info)
        self.assertEqual(normalized["calories"], 300.0)
        self.assertEqual(normalized["sugar"], 10.0)
        self.assertEqual(normalized["sodium"], 400.0)

    def test_validate_nutrition_data(self):
        valid_data = {
            "calories": 100,
            "sugar": 5,
            "sodium": 200
        }
        invalid_data = {
            "calories": 100,
            "sugar": None,
            "sodium": None
        }
        self.assertTrue(validate_nutrition_data(valid_data)["is_valid"])
        self.assertFalse(validate_nutrition_data(invalid_data)["is_valid"])


class TestMLService(unittest.TestCase):
    def test_predict_risk(self):
        # Test High Risk prediction values
        high_risk_nutrition = {
            "calories": 450,
            "sugar": 25,
            "sodium": 950,
            "protein": 2,
            "total_fat": 20,
            "total_carbs": 60,
            "fiber": 1
        }
        result = predict_risk(high_risk_nutrition)
        self.assertIn("risk_label", result)
        self.assertIn("confidence", result)
        self.assertIn("probabilities", result)
        self.assertIn(result["risk_label"], ["High Risk", "Moderate Risk", "Low Risk"])


class TestRAGService(unittest.TestCase):
    def test_retrieve_guidelines(self):
        # Query matching Weight Loss guidelines
        facts = retrieve_guidelines("I want advice on fat loss and calories")
        self.assertGreater(len(facts), 0)
        self.assertEqual(facts[0]["title"], "Weight Management & Satiety")

        # Query matching Additive search
        facts_additive = retrieve_guidelines("is maltodextrin bad")
        self.assertGreater(len(facts_additive), 0)
        self.assertEqual(facts_additive[0]["title"], "Maltodextrin")


if __name__ == "__main__":
    unittest.main()
