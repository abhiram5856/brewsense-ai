from fastapi import FastAPI, UploadFile, File, Depends, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, EmailStr, field_validator
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from typing import Dict, Any, Optional, List
import re
import shutil
import os
import json
import requests
import google.generativeai as genai
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from dotenv import load_dotenv

from app.services.ocr_service import extract_text_from_image

from app.services.nlp_service import (
    filter_low_confidence,
    normalize_text,
    extract_nutrition_entities,
    extract_ingredients,
    extract_allergens,
    get_ingredient_insights
)

from app.services.data_standardization import (
    extract_serving_info,
    normalize_to_100g,
    validate_nutrition_data,
    assess_ocr_confidence
)

from app.services.feature_engineering import build_ml_features
from app.services.decision_coach_service import generate_decision_coaching
from app.services.ml_service import predict_risk
from app.services.rag_service import retrieve_guidelines
from app.services.auth import (
    hash_password, verify_password,
    create_access_token, decode_access_token
)
from app.database import (
    init_db, create_user, get_user_by_email, get_user_by_id,
    save_scan, get_user_scans, get_scan_detail, delete_scan,
    update_user_profile, calculate_user_streak,
    save_logged_serving, get_user_logged_servings,
    delete_logged_serving, clear_user_logged_servings
)


# Load environment variables
load_dotenv()

# Initialize database on startup
init_db()

# Setup Gemini API key if present in environment
gemini_key = os.environ.get("GEMINI_API_KEY")
if gemini_key:
    genai.configure(api_key=gemini_key)

# ==========================================
# RATE LIMITER
# ==========================================
limiter = Limiter(key_func=get_remote_address)

app = FastAPI(title="Nutriq AI", version="2.1.0")

# Register rate limit error handler
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ==========================================
# CORS — driven by ALLOWED_ORIGINS env var
# ==========================================
_raw_origins = os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000")
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)


# ==========================================
# PYDANTIC MODELS
# ==========================================

_EMAIL_RE = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$")

class RegisterRequest(BaseModel):
    email: str
    username: str
    password: str

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not _EMAIL_RE.match(v):
            raise ValueError("Invalid email address format.")
        return v

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2 or len(v) > 32:
            raise ValueError("Username must be between 2 and 32 characters.")
        if not re.match(r"^[a-zA-Z0-9_.-]+$", v):
            raise ValueError("Username may only contain letters, numbers, underscores, hyphens and dots.")
        return v

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError("Password must be at least 6 characters.")
        if len(v) > 128:
            raise ValueError("Password too long (max 128 characters).")
        return v


class LoginRequest(BaseModel):
    email: str
    password: str


class GoogleLoginRequest(BaseModel):
    token: str


class ProfileUpdateRequest(BaseModel):
    dietary_profile: str
    calorie_limit: int
    sodium_limit: int
    sugar_limit: int

    @field_validator("dietary_profile")
    @classmethod
    def validate_diet_profile(cls, v: str) -> str:
        valid_profiles = ["general", "diabetic", "heart", "keto", "vegan", "gluten_free"]
        v = v.strip().lower()
        if v not in valid_profiles:
            raise ValueError(f"Invalid dietary profile. Must be one of: {', '.join(valid_profiles)}")
        return v

    @field_validator("calorie_limit", "sodium_limit", "sugar_limit")
    @classmethod
    def validate_limits(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("Limits must be positive integers.")
        return v


class ChatRequest(BaseModel):
    message: str
    context: Optional[Dict[str, Any]] = None


class ServingLogRequest(BaseModel):
    name: str
    calories: int
    sugar: float
    sodium: int


# ==========================================
# AUTH HELPER — extract current user from JWT
# ==========================================

def get_current_user(authorization: Optional[str] = Header(default=None)) -> Optional[dict]:
    """
    Optionally extract the authenticated user from the Authorization header.
    Returns the user dict if valid JWT, else None (unauthenticated but allowed).
    """
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    payload = decode_access_token(token)
    if not payload:
        return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    return get_user_by_id(int(user_id))


def require_auth(authorization: Optional[str] = Header(default=None)) -> dict:
    """
    Strictly require authentication. Raises 401 if token is missing or invalid.
    """
    user = get_current_user(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required. Please log in.")
    return user


# ==========================================
# SCORE HELPER
# ==========================================

def calculate_health_score(ml_prediction: dict, ml_features: dict, normalized_nutrition: dict) -> int:
    prediction = ml_prediction.get("risk_label", "Moderate Risk")
    score = 100
    if prediction == "High Risk":
        score -= 30
    elif prediction == "Moderate Risk":
        score -= 15
    if ml_features.get("high_sodium_flag"):
        score -= 15
    if ml_features.get("high_sugar_flag"):
        score -= 15
    if ml_features.get("high_calorie_flag"):
        score -= 10
    if ml_features.get("has_preservative"):
        score -= 10
    if ml_features.get("has_refined_oil"):
        score -= 10
    
    # Added Sugars deduction (-2 points per gram, normalized to 100g)
    added_sugars = normalized_nutrition.get("added_sugars") or 0
    score -= round(added_sugars * 2)

    protein = normalized_nutrition.get("protein") or 0
    fiber = normalized_nutrition.get("fiber") or 0
    if protein >= 8:
        score += 10
    if fiber >= 3:
        score += 10
        
    # Enforce score caps based on Random Forest risk prediction
    max_limit = 100
    if prediction == "High Risk":
        max_limit = 65
    elif prediction == "Moderate Risk":
        max_limit = 80

    return max(12, min(max_limit, score))


# ==========================================
# BOT RESPONSE GENERATOR
# ==========================================

def generate_bot_response(message: str, context: Optional[dict]) -> str:
    msg = message.lower().strip()

    nutrition = {}
    ingredients = []
    allergens = []
    risk_label = "unknown"
    confidence = 0.0
    decision_coaching = {}
    user_profile = "General"

    if context:
        nutrition = context.get("normalized_nutrition", {}) or {}
        ingredients = context.get("ingredients", []) or []
        allergens = context.get("allergens", []) or []
        decision_coaching = context.get("decision_coaching", {}) or {}
        user_profile = context.get("user_profile", "General")
        ml_pred = context.get("ml_prediction", {})
        if isinstance(ml_pred, dict):
            risk_label = ml_pred.get("risk_label", "unknown")
            confidence = ml_pred.get("confidence", 0.0)
        else:
            risk_label = str(ml_pred)

    sugar = nutrition.get("sugar") or 0.0
    sodium = nutrition.get("sodium") or 0.0
    calories = nutrition.get("calories") or 0.0
    protein = nutrition.get("protein") or 0.0
    fiber = nutrition.get("fiber") or 0.0

    retrieved_facts = retrieve_guidelines(message, top_k=2)
    retrieved_context_str = ""
    if retrieved_facts:
        retrieved_context_str = "\n".join(
            f"- [{fact['source']} - {fact['title']}]: {fact['content']}"
            for fact in retrieved_facts
        )

    # Try Gemini
    gemini_key = os.environ.get("GEMINI_API_KEY")
    if gemini_key:
        try:
            prompt = f"""
            You are the Nutriq AI Health & Diet Coach. Answer the user's question about the food product analyzed.

            PRODUCT SCAN CONTEXT:
            - Filename: {context.get('filename') if context else 'Unknown'}
            - User's Active Dietary Profile: {user_profile}
            - Random Forest Risk Classification: {risk_label} (Confidence: {int(confidence * 100)}%)
            - Normalized Nutrition (per 100g/100ml):
              * Calories: {calories} kcal, Sugar: {sugar}g, Sodium: {sodium}mg
              * Protein: {protein}g, Fat: {nutrition.get('total_fat', 0)}g
              * Carbs: {nutrition.get('total_carbs', 0)}g, Fiber: {fiber}g
            - Ingredients: {', '.join(ingredients) if ingredients else 'Not detected'}
            - Allergens: {', '.join(allergens) if allergens else 'None detected'}
            - Coaching Insights: {decision_coaching.get('risk_summary', 'N/A')}

            ADDITIONAL DIETARY & CLINICAL KNOWLEDGE (RAG):
            {retrieved_context_str if retrieved_context_str else 'No specific background guidelines found.'}

            USER QUESTION: "{message}"

            INSTRUCTIONS:
            1. Answer directly, clearly, and concisely (under 4-5 sentences).
            2. Base explanations on scientific facts about diet and metabolism.
            3. Keep tone friendly, helpful, professional.
            4. Tailor advice to the user's active profile ({user_profile}).
            """
            model = genai.GenerativeModel("gemini-1.5-flash")
            response = model.generate_content(prompt)
            return response.text.strip()
        except Exception as e:
            print(f"Gemini API failed: {e}. Using rule-based fallback...")

    # Rule-based fallback
    rag_addition = ""
    if retrieved_facts and retrieved_facts[0]["score"] >= 3:
        best_fact = retrieved_facts[0]
        rag_addition = f"\n\n[Scientific Reference - {best_fact['title']}]: {best_fact['content']}"

    if "weight loss" in msg or "dieting" in msg or "fat loss" in msg or "slim" in msg:
        if calories > 300:
            return f"For weight loss, this product is less ideal. It contains {calories} kcal per 100g, which is quite calorie-dense. Predicted risk: '{risk_label}'.{rag_addition}"
        return f"This product has {calories} kcal per 100g — moderate. Pairing with protein or fiber helps satiety.{rag_addition}"

    elif "sodium" in msg or "salt" in msg or "blood pressure" in msg:
        if sodium > 600:
            return f"Sodium is high ({sodium}mg/100g). AHA recommends staying under 2300mg/day. Balance with low-sodium meals.{rag_addition}"
        return f"Sodium is moderate at {sodium}mg/100g. Still good to monitor intake across all meals.{rag_addition}"

    elif "diabetic" in msg or "diabetes" in msg or "sugar" in msg or "insulin" in msg:
        if sugar > 15:
            return f"With {sugar}g sugar/100g, this product is not ideal for diabetics. Look for options with <5g sugar.{rag_addition}"
        return f"Sugar is relatively low at {sugar}g/100g. However, check for maltodextrin or high-GI sweeteners.{rag_addition}"

    elif "maltodextrin" in msg:
        has_malto = any("maltodextrin" in ing.lower() for ing in ingredients)
        if has_malto:
            return f"Maltodextrin detected — it's a high-GI processed carb that can cause rapid blood sugar spikes.{rag_addition}"
        return f"Maltodextrin is not listed in this product. It's a common additive to watch for in processed foods.{rag_addition}"

    elif "allergen" in msg or "allergic" in msg or "safe" in msg:
        if allergens:
            return f"Allergens detected: {', '.join(allergens)}. Avoid if you have sensitivities.{rag_addition}"
        return f"No common allergens detected. Always verify cross-contamination on physical packaging.{rag_addition}"

    elif "ingredients" in msg or "contains" in msg:
        if ingredients:
            return f"Ingredients: {', '.join(ingredients[:10])}. Risk classification: '{risk_label}'.{rag_addition}"
        return f"No ingredient list detected. Ensure the OCR scan includes the 'Ingredients:' section.{rag_addition}"

    return (
        f"I am your Nutriq AI Coach. This product is categorized as '{risk_label}' "
        f"({int(confidence * 100)}% confidence). Contains {calories} kcal, {sugar}g sugar, {sodium}mg sodium per 100g. "
        f"Ask me about weight loss, diabetes, allergens, or specific ingredients!{rag_addition}"
    )


# ==========================================
# ROUTES — Health Check
# ==========================================

@app.get("/")
def root():
    return {"message": "Nutriq AI v2.0 running", "auth": "JWT enabled", "db": "SQLite active"}


# ==========================================
# ROUTES — Authentication
# ==========================================

@app.post("/auth/register")
@limiter.limit("5/minute")
def register(request: Request, payload: RegisterRequest):
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    if len(payload.username.strip()) < 2:
        raise HTTPException(status_code=400, detail="Username must be at least 2 characters.")

    hashed = hash_password(payload.password)
    user = create_user(payload.email, payload.username, hashed)
    if not user:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    token = create_access_token({"sub": str(user["id"])})
    return {
        "message": "Account created successfully.",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "email": user["email"],
            "username": user["username"],
            "dietary_profile": user.get("dietary_profile", "general"),
            "calorie_limit": user.get("calorie_limit", 2000),
            "sodium_limit": user.get("sodium_limit", 2300),
            "sugar_limit": user.get("sugar_limit", 50)
        }
    }


@app.post("/auth/login")
@limiter.limit("5/minute")
def login(request: Request, payload: LoginRequest):
    user = get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token({"sub": str(user["id"])})
    return {
        "message": "Login successful.",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "email": user["email"],
            "username": user["username"],
            "dietary_profile": user.get("dietary_profile", "general"),
            "calorie_limit": user.get("calorie_limit", 2000),
            "sodium_limit": user.get("sodium_limit", 2300),
            "sugar_limit": user.get("sugar_limit", 50)
        }
    }


@app.post("/auth/google")
@limiter.limit("10/minute")
def google_login(request: Request, payload: GoogleLoginRequest):
    google_client_id = os.environ.get("GOOGLE_CLIENT_ID")
    if not google_client_id:
        raise HTTPException(status_code=500, detail="GOOGLE_CLIENT_ID is not configured on the backend.")

    try:
        # Verify Google ID Token
        idinfo = id_token.verify_oauth2_token(
            payload.token,
            google_requests.Request(),
            google_client_id
        )

        email = idinfo.get("email")
        if not email:
            raise HTTPException(status_code=400, detail="Google token does not contain email info.")
        email = email.lower().strip()

        username = idinfo.get("name") or idinfo.get("given_name") or email.split("@")[0]
        username = username.strip()

        # Check if user exists
        user = get_user_by_email(email)
        if not user:
            # Create user with a random secure password since password field cannot be null
            import secrets
            random_password = secrets.token_urlsafe(32)
            hashed = hash_password(random_password)
            user = create_user(email, username, hashed)
            if not user:
                raise HTTPException(status_code=500, detail="Failed to create user account.")

        # Generate session JWT
        token = create_access_token({"sub": str(user["id"])})
        return {
            "message": "Google Login successful.",
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user["id"],
                "email": user["email"],
                "username": user["username"],
                "dietary_profile": user.get("dietary_profile", "general"),
                "calorie_limit": user.get("calorie_limit", 2000),
                "sodium_limit": user.get("sodium_limit", 2300),
                "sugar_limit": user.get("sugar_limit", 50)
            }
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid Google ID token: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Google Authentication error: {str(e)}")


@app.get("/auth/me")
def get_me(current_user: dict = Depends(require_auth)):
    streak = calculate_user_streak(current_user["id"])
    return {
        "user": current_user,
        "streak": streak
    }


@app.put("/auth/profile")
def update_profile(payload: ProfileUpdateRequest, current_user: dict = Depends(require_auth)):
    success = update_user_profile(
        user_id=current_user["id"],
        dietary_profile=payload.dietary_profile,
        calorie_limit=payload.calorie_limit,
        sodium_limit=payload.sodium_limit,
        sugar_limit=payload.sugar_limit
    )
    if not success:
        raise HTTPException(status_code=500, detail="Failed to update user profile in database.")
    
    # Fetch updated user object
    updated_user = get_user_by_id(current_user["id"])
    return {
        "message": "Profile updated successfully.",
        "user": updated_user
    }


# ==========================================
# ROUTES — Scan History
# ==========================================

@app.get("/history")
def fetch_history(current_user: dict = Depends(require_auth)):
    scans = get_user_scans(current_user["id"])
    return {"scans": scans, "total": len(scans)}


@app.get("/history/{scan_id}")
def fetch_scan_detail(scan_id: int, current_user: dict = Depends(require_auth)):
    scan = get_scan_detail(scan_id, current_user["id"])
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found.")
    # Deserialize JSON fields
    for field in ["nutrition_json", "coaching_json", "allergens_json", "ingredients_json"]:
        if scan.get(field):
            try:
                scan[field.replace("_json", "")] = json.loads(scan[field])
            except Exception:
                pass
    return {"scan": scan}


@app.delete("/history/{scan_id}")
def remove_scan(scan_id: int, current_user: dict = Depends(require_auth)):
    success = delete_scan(scan_id, current_user["id"])
    if not success:
        raise HTTPException(status_code=404, detail="Scan not found or already deleted.")
    return {"message": "Scan deleted successfully."}


# ==========================================
# ROUTES — Logged Servings
# ==========================================

from datetime import datetime

@app.post("/servings")
def log_serving(payload: ServingLogRequest, current_user: dict = Depends(require_auth)):
    serving_id = save_logged_serving(
        user_id=current_user["id"],
        name=payload.name,
        calories=payload.calories,
        sugar=payload.sugar,
        sodium=payload.sodium
    )
    return {
        "message": "Serving logged successfully.",
        "serving": {
            "id": str(serving_id),
            "name": payload.name,
            "calories": payload.calories,
            "sugar": payload.sugar,
            "sodium": payload.sodium,
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }
    }


@app.get("/servings")
def fetch_servings(current_user: dict = Depends(require_auth)):
    servings = get_user_logged_servings(current_user["id"])
    formatted = []
    for s in servings:
        # SQLite datetime('now') returns "YYYY-MM-DD HH:MM:SS"
        ts = s["created_at"]
        if " " in ts:
            ts = ts.replace(" ", "T") + "Z"
        formatted.append({
            "id": str(s["id"]),
            "name": s["name"],
            "calories": s["calories"],
            "sugar": s["sugar"],
            "sodium": s["sodium"],
            "timestamp": ts
        })
    return {"servings": formatted, "total": len(formatted)}


@app.delete("/servings/{serving_id}")
def remove_serving(serving_id: int, current_user: dict = Depends(require_auth)):
    success = delete_logged_serving(serving_id, current_user["id"])
    if not success:
        raise HTTPException(status_code=404, detail="Serving not found or already deleted.")
    return {"message": "Serving deleted successfully."}


@app.delete("/servings")
def reset_servings(current_user: dict = Depends(require_auth)):
    clear_user_logged_servings(current_user["id"])
    return {"message": "All servings cleared successfully."}



# ==========================================
# ROUTES — OCR Analysis (with optional auth)
# ==========================================

@app.post("/ocr")
async def run_ocr(file: UploadFile = File(...),
                  authorization: Optional[str] = Header(default=None)):
    file_path = os.path.join(UPLOAD_DIR, file.filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # STEP 1: OCR
    extracted_text = extract_text_from_image(file_path)
    ocr_confidence = assess_ocr_confidence(extracted_text)

    # STEP 2: Cleanup
    filtered_text = filter_low_confidence(extracted_text)
    cleaned_text = normalize_text(filtered_text)

    # STEP 3: NLP Extraction
    nutrition_data = extract_nutrition_entities(cleaned_text)
    ingredients = extract_ingredients(cleaned_text)
    allergens = extract_allergens(cleaned_text)
    ingredient_insights = get_ingredient_insights(ingredients)

    # STEP 4: Standardization
    serving_info = extract_serving_info(cleaned_text)
    normalized_nutrition = normalize_to_100g(nutrition_data, serving_info)
    validation = validate_nutrition_data(normalized_nutrition)

    # STEP 5: ML Features & Prediction
    ml_features = build_ml_features(normalized_nutrition, allergens, ingredient_insights)
    ml_prediction = predict_risk(normalized_nutrition)

    # STEP 6: Decision Coaching
    decision_coaching = generate_decision_coaching(ml_features, ingredient_insights)

    # STEP 7: Compute health score
    health_score = calculate_health_score(ml_prediction, ml_features, normalized_nutrition)

    # STEP 8: Optionally save to history if user is authenticated
    current_user = get_current_user(authorization)
    saved_scan_id = None
    if current_user:
        try:
            saved_scan_id = save_scan(
                user_id=current_user["id"],
                filename=file.filename,
                risk_label=ml_prediction.get("risk_label", ""),
                confidence=ml_prediction.get("confidence", 0.0),
                health_score=health_score,
                nutrition_json=json.dumps(normalized_nutrition),
                coaching_json=json.dumps(decision_coaching),
                allergens_json=json.dumps(allergens),
                ingredients_json=json.dumps(ingredients)
            )
        except Exception as e:
            print(f"Failed to save scan to history: {e}")

    return {
        "filename": file.filename,
        "saved_scan_id": saved_scan_id,

        # OCR
        "ocr_results": extracted_text,
        "ocr_confidence": ocr_confidence,

        # Cleaned text
        "cleaned_text": cleaned_text,

        # Raw extraction
        "nutrition_data": nutrition_data,
        "ingredients": ingredients,
        "allergens": allergens,
        "ingredient_insights": ingredient_insights,

        # Standardized data
        "serving_info": serving_info,
        "normalized_nutrition": normalized_nutrition,
        "validation": validation,

        # ML-ready features & predictions
        "ml_features": ml_features,
        "ml_prediction": ml_prediction,
        "health_score": health_score,

        # Premium coaching layer
        "decision_coaching": decision_coaching
    }


# ==========================================
# ROUTES — Barcode Lookup
# ==========================================

@app.get("/barcode/{barcode}")
def lookup_barcode(barcode: str, authorization: Optional[str] = Header(default=None)):
    # Call Open Food Facts API
    url = f"https://world.openfoodfacts.org/api/v2/product/{barcode}.json"
    try:
        headers = {"User-Agent": "NutriQAI/2.1.0 (contact: info@nutriq.com)"}
        response = requests.get(url, headers=headers, timeout=5)
        if response.status_code != 200:
            raise HTTPException(status_code=404, detail="Product not found on Open Food Facts.")
        data = response.json()
    except HTTPException as he:
        raise he
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Open Food Facts API error: {str(e)}")

    if data.get("status") != 1:
        raise HTTPException(status_code=404, detail="Product not found on Open Food Facts.")

    product = data.get("product", {})
    product_name = product.get("product_name") or product.get("product_name_en") or f"Barcode Product {barcode}"
    
    # Extract ingredients text
    ingredients_text = product.get("ingredients_text") or product.get("ingredients_text_en") or ""
    
    # Extract nutrition info (which Open Food Facts already normalizes per 100g)
    nutriments = product.get("nutriments", {})
    
    # Open Food Facts has:
    # - energy-kcal_100g or energy_100g (which could be in kJ, so check energy-kcal first)
    calories = nutriments.get("energy-kcal_100g")
    if calories is None:
        energy_100g = nutriments.get("energy_100g")
        if energy_100g is not None:
            # convert kJ to kcal
            calories = round(energy_100g / 4.184, 1)
        else:
            calories = 0.0

    # Map nutrients (sodium is in g in OFF, we need mg!)
    sodium_g = nutriments.get("sodium_100g")
    sodium_mg = round(sodium_g * 1000, 1) if sodium_g is not None else 0.0

    normalized_nutrition = {
        "calories": float(calories or 0.0),
        "total_fat": float(nutriments.get("fat_100g") or 0.0),
        "total_carbs": float(nutriments.get("carbohydrates_100g") or 0.0),
        "protein": float(nutriments.get("proteins_100g") or 0.0),
        "sugar": float(nutriments.get("sugars_100g") or 0.0),
        "sodium": float(sodium_mg),
        "fiber": float(nutriments.get("fiber_100g") or 0.0),
    }

    # STEP 3: NLP Extraction from ingredients text (to be consistent with OCR pipeline)
    # We normalize the text first
    cleaned_text = normalize_text(ingredients_text) if ingredients_text else ""
    ingredients = extract_ingredients(cleaned_text) if cleaned_text else []
    
    # If ingredients is empty but OFF has ingredients tags, we can use them as a fallback
    if not ingredients and product.get("ingredients_tags"):
        ingredients = [tag.replace("en:", "").replace("-", " ") for tag in product.get("ingredients_tags")]
    
    allergens = extract_allergens(cleaned_text) if cleaned_text else []
    ingredient_insights = get_ingredient_insights(ingredients)

    # Validate nutrition
    validation = validate_nutrition_data(normalized_nutrition)

    # STEP 5: ML Features & Prediction
    ml_features = build_ml_features(normalized_nutrition, allergens, ingredient_insights)
    ml_prediction = predict_risk(normalized_nutrition)

    # STEP 6: Decision Coaching
    decision_coaching = generate_decision_coaching(ml_features, ingredient_insights)

    # STEP 7: Compute health score
    health_score = calculate_health_score(ml_prediction, ml_features, normalized_nutrition)

    # STEP 8: Save to history if authenticated
    current_user = get_current_user(authorization)
    saved_scan_id = None
    filename = f"{product_name} (Barcode: {barcode})"
    if current_user:
        try:
            saved_scan_id = save_scan(
                user_id=current_user["id"],
                filename=filename,
                risk_label=ml_prediction.get("risk_label", ""),
                confidence=ml_prediction.get("confidence", 0.0),
                health_score=health_score,
                nutrition_json=json.dumps(normalized_nutrition),
                coaching_json=json.dumps(decision_coaching),
                allergens_json=json.dumps(allergens),
                ingredients_json=json.dumps(ingredients)
            )
        except Exception as e:
            print(f"Failed to save barcode scan to history: {e}")

    return {
        "filename": filename,
        "saved_scan_id": saved_scan_id,

        # Barcode source
        "ocr_results": f"Barcode lookup for {barcode}: {product_name}",
        "ocr_confidence": 1.0,

        # Cleaned text
        "cleaned_text": cleaned_text,

        # Raw extraction
        "nutrition_data": normalized_nutrition, # for backward compatibility
        "ingredients": ingredients,
        "allergens": allergens,
        "ingredient_insights": ingredient_insights,

        # Standardized data
        "serving_info": {"serving_size": 100.0, "serving_unit": "g", "servings_per_container": 1.0},
        "normalized_nutrition": normalized_nutrition,
        "validation": validation,

        # ML-ready features & predictions
        "ml_features": ml_features,
        "ml_prediction": ml_prediction,
        "health_score": health_score,

        # Premium coaching layer
        "decision_coaching": decision_coaching
    }


# ==========================================
# ROUTES — Chat
# ==========================================

@app.post("/chat")
async def chat_with_bot(request: ChatRequest):
    response = generate_bot_response(request.message, request.context)
    return {"reply": response}