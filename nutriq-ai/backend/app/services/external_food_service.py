import requests


def fetch_openfoodfacts_ingredient_info(query):
    url = "https://world.openfoodfacts.org/cgi/search.pl"

    params = {
        "search_terms": query,
        "search_simple": 1,
        "action": "process",
        "json": 1
    }

    try:
        response = requests.get(url, params=params, timeout=5)

        if response.status_code != 200:
            return None

        data = response.json()

        if not data.get("products"):
            return None

        product = data["products"][0]

        return {
            "product_name": product.get("product_name"),
            "ingredients_text": product.get("ingredients_text"),
            "nutriscore": product.get("nutriscore_grade")
        }

    except Exception:
        return None