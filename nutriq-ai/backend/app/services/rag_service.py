import re
from typing import List, Dict, Any
from app.services.nlp_service import INGREDIENT_KNOWLEDGE

# Curated general scientific guidelines and recommendations
NUTRITION_GUIDELINES = [
    {
        "title": "Blood Sugar & Diabetes Management",
        "topics": ["diabetic", "diabetes", "sugar", "insulin", "glycemic", "sweetener", "glucose", "carbs"],
        "content": "For blood sugar management and diabetes: limit high-sugar foods (ideally <5g sugar per 100g). Watch out for hidden high-glycemic sweeteners like maltodextrin (glycemic index > 100), which can spike blood glucose rapidly. Standard artificial sweeteners (aspartame, sucralose) are non-caloric alternatives but best consumed in moderation."
    },
    {
        "title": "Blood Pressure & Sodium Guidelines",
        "topics": ["sodium", "salt", "bp", "blood pressure", "hypertension", "kidneys", "cardiovascular", "heart"],
        "content": "For blood pressure and sodium management: the FDA recommends limiting daily sodium intake to less than 2300 mg (approx. 1 teaspoon of salt). High sodium foods (>600mg per 100g) increase water retention and arterial pressure. Balance salty foods by drinking extra water and eating potassium-rich foods (bananas, spinach)."
    },
    {
        "title": "Weight Management & Satiety",
        "topics": ["weight", "diet", "calorie", "fat loss", "slim", "deficit", "satiety", "calories", "obesity"],
        "content": "For weight loss and management: maintain a moderate caloric deficit. Be cautious with high-calorie-density items (above 300 kcal per 100g). Foods high in protein (above 8-10g per 100g) and dietary fiber (above 3-5g per 100g) help increase satiety and prevent overeating."
    },
    {
        "title": "Cardiovascular Health & Dietary Fats",
        "topics": ["oil", "fat", "saturated", "cholesterol", "palm", "canola", "lipid", "trans fat"],
        "content": "For cardiovascular health and fats: reduce processed refined oils like palm oil, which is high in saturated fats. Prefer monounsaturated or polyunsaturated fats from whole foods (nuts, avocados, olive oil) to maintain a healthy lipid/cholesterol profile."
    },
    {
        "title": "Food Preservatives & Additives Safety",
        "topics": ["preservative", "additive", "benzoate", "sorbate", "chemical", "color", "dye", "artificial", "flavor"],
        "content": "For clean eating and additives: preservatives like sodium benzoate and potassium sorbate extend shelf life but may trigger sensitivities in some individuals. Synthetic color additives (e.g., Red 40, Yellow 5) are regulated but best minimized in standard diets."
    },
    {
        "title": "Food Allergens & Gluten Sensitivity",
        "topics": ["allergen", "allergy", "soy", "milk", "wheat", "egg", "gluten", "peanuts", "nuts", "celiac"],
        "content": "For allergies and food safety: common allergens include milk, soy, wheat (gluten), eggs, peanuts, and tree nuts. Read product labels for cross-contamination warnings. For gluten sensitivity or celiac disease, avoid wheat-derived ingredients."
    }
]


def retrieve_guidelines(query: str, top_k: int = 2) -> List[Dict[str, Any]]:
    """
    Retrieves the most relevant scientific guidelines and ingredient knowledge facts
    matching the user's chat query.
    
    Parameters:
        query (str): The search query from the user chat.
        top_k (int): Number of top matches to retrieve.
        
    Returns:
        List[Dict[str, Any]]: A list of dictionaries containing:
            - source (str): The origin of the knowledge ('Ingredient Database' or 'Clinical Guidelines')
            - title (str): The title of the matched context
            - content (str): Detailed text context for LLM prompt augmentation
            - score (int): Match relevance score
    """
    if not query:
        return []

    # Clean and tokenize query words
    query_clean = re.sub(r'[^a-zA-Z0-9\s]', '', query.lower())
    query_words = set(w for w in query_clean.split() if len(w) > 2)
    
    results = []

    # 1. Search ingredient knowledge base
    for ingredient, info in INGREDIENT_KNOWLEDGE.items():
        score = 0
        ingredient_clean = ingredient.lower()
        category_clean = info.get("category", "").lower()
        explanation_clean = info.get("explanation", "").lower()
        
        # Exact keyword match or word overlap
        if ingredient_clean in query_clean:
            score += 10
            
        for word in query_words:
            if word in ingredient_clean:
                score += 5
            if word in category_clean:
                score += 3
            if word in explanation_clean:
                score += 1
                
        if score > 0:
            results.append({
                "source": "Ingredient Database",
                "title": ingredient.capitalize(),
                "content": f"{ingredient.capitalize()} ({info['category']}) - Risk Level: {info['risk']}. {info['explanation']}",
                "score": score
            })

    # 2. Search general clinical and dietetic guidelines
    for guideline in NUTRITION_GUIDELINES:
        score = 0
        title_clean = guideline["title"].lower()
        content_clean = guideline["content"].lower()
        
        # Exact matching for multi-word or single-word topics
        for topic in guideline["topics"]:
            if topic in query_clean:
                score += 5
                
        # Word matches on title or content
        for word in query_words:
            if word in title_clean:
                score += 3
            if word in content_clean:
                score += 1
                
        if score > 0:
            results.append({
                "source": "Clinical Guidelines",
                "title": guideline["title"],
                "content": guideline["content"],
                "score": score
            })

    # Sort results by score in descending order
    results.sort(key=lambda x: x["score"], reverse=True)
    
    # Return top_k matches
    return results[:top_k]
