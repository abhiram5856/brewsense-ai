"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Upload,
  ChevronRight,
  MessageSquare,
  AlertTriangle,
  HeartPulse,
  RefreshCw,
  X,
  ArrowRight,
  ShieldAlert,
  CheckCircle,
  HelpCircle,
  Activity,
  Flame,
  Info,
  Clock,
  Sparkles,
  ArrowRightLeft,
  History,
  Trash2,
  Download,
  Leaf,
  ChevronDown,
  ExternalLink,
  Volume2,
  VolumeX,
  Settings,
  Check,
  Plus,
  LogIn,
  LogOut,
  User,
  Cloud,
  Lock,
  Mail,
  Eye,
  EyeOff,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ScanHistoryEntry {
  id: string;
  filename: string;
  scannedAt: string;
  riskLabel: string;
  confidence: number;
  healthScore: number;
  data: any;
  previewUrl: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const HISTORY_KEY = "nutriq_scan_history";
const MAX_HISTORY = 5;
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Nutrition daily reference values (FDA 2000 kcal diet)
const DAILY_VALUES: Record<string, { dv: number; unit: string }> = {
  calories:    { dv: 2000, unit: "kcal" },
  total_carbs: { dv: 275,  unit: "g" },
  total_fat:   { dv: 78,   unit: "g" },
  protein:     { dv: 50,   unit: "g" },
  sugar:       { dv: 50,   unit: "g" },
  sodium:      { dv: 2300, unit: "mg" },
  fiber:       { dv: 28,   unit: "g" },
};

// Curated healthier ingredient alternatives
const INGREDIENT_ALTERNATIVES: Record<string, { swaps: string[]; reason: string }> = {
  "palm oil":         { swaps: ["Avocado oil", "Extra-virgin olive oil", "Sunflower oil"], reason: "Lower in saturated fats; better cardiovascular profile." },
  "refined palm oil": { swaps: ["Avocado oil", "Extra-virgin olive oil", "Sunflower oil"], reason: "Lower in saturated fats; better cardiovascular profile." },
  "maltodextrin":     { swaps: ["Tapioca starch", "Arrowroot powder", "Potato starch"], reason: "Lower glycemic index; less insulin spike." },
  "monosodium glutamate (msg)": { swaps: ["Nutritional yeast", "Mushroom powder", "Kombu dashi"], reason: "Natural umami without additive concerns." },
  "msg":              { swaps: ["Nutritional yeast", "Mushroom powder", "Kombu dashi"], reason: "Natural umami without additive concerns." },
  "potassium sorbate": { swaps: ["Vitamin E (tocopherol)", "Rosemary extract", "Citric acid"], reason: "Natural preservatives with fewer health concerns." },
  "sodium carbonate": { swaps: ["Baking powder", "Calcium carbonate", "Potassium carbonate"], reason: "Milder alkaline agent, lower sodium load." },
  "high fructose corn syrup": { swaps: ["Raw honey", "Pure maple syrup", "Coconut sugar"], reason: "Lower GI and less processed sweetener options." },
  "artificial flavor": { swaps: ["Natural spice blends", "Vanilla extract", "Herb infusions"], reason: "Whole-food flavor with no synthetic additives." },
  "hydrogenated oil": { swaps: ["Virgin coconut oil", "Grass-fed butter", "Avocado oil"], reason: "Trans-fat free alternatives." },
  "sodium nitrite":   { swaps: ["Celery juice powder", "Sea salt curing", "Vinegar-based preservation"], reason: "Natural nitrate-free curing methods." },
  "carrageenan":      { swaps: ["Guar gum", "Agar-agar", "Locust bean gum"], reason: "Less controversial thickener/stabilizer options." },
  "bleached flour":   { swaps: ["Whole wheat flour", "Spelt flour", "Oat flour"], reason: "Higher fiber, unbleached, more nutrients retained." },
  "white sugar":      { swaps: ["Coconut sugar", "Medjool dates", "Raw honey"], reason: "Lower glycemic index, some micronutrients retained." },
  "sodium benzoate":  { swaps: ["Vitamin C (ascorbic acid)", "Citric acid", "Rosemary extract"], reason: "Natural antioxidant preservatives." },
};

const checkNonVegan = (ingredients: string[]) => {
  const animalKeywords = [
    "milk", "egg", "whey", "casein", "gelatin", "honey", "lard", "beef", "chicken", 
    "pork", "fish", "butter", "cheese", "cream", "tallow", "anchov", "carmine", "cochineal"
  ];
  return ingredients.filter((ing) => 
    animalKeywords.some((keyword) => ing.toLowerCase().includes(keyword))
  );
};

const checkGluten = (ingredients: string[]) => {
  const glutenKeywords = ["wheat", "barley", "rye", "malt", "gluten", "spelt", "semolina"];
  return ingredients.filter((ing) => 
    glutenKeywords.some((keyword) => ing.toLowerCase().includes(keyword))
  );
};

const INGREDIENT_KNOWLEDGE: Record<string, { category: string; risk: string; explanation: string }> = {
  "maltodextrin": {
    category: "Processed carbohydrate",
    risk: "Moderate",
    explanation: "A processed starch with a glycemic index higher than table sugar, which may cause rapid insulin spikes."
  },
  "monosodium glutamate": {
    category: "Flavor enhancer",
    risk: "Low to Moderate",
    explanation: "Enhances savory flavor. Safe in normal amounts, but may trigger sensitivities in some individuals."
  },
  "monosodium glutamate (msg)": {
    category: "Flavor enhancer",
    risk: "Low to Moderate",
    explanation: "Enhances savory flavor. Safe in normal amounts, but may trigger sensitivities in some individuals."
  },
  "msg": {
    category: "Flavor enhancer",
    risk: "Low to Moderate",
    explanation: "Enhances savory flavor. Safe in normal amounts, but may trigger sensitivities in some individuals."
  },
  "sodium benzoate": {
    category: "Preservative",
    risk: "Moderate",
    explanation: "Common preservative used to inhibit mold, yeast, and bacteria in acidic foods and drinks."
  },
  "potassium sorbate": {
    category: "Preservative",
    risk: "Moderate",
    explanation: "Common preservative used to prevent mold and yeast growth. Best consumed in moderation."
  },
  "citric acid": {
    category: "Acidity regulator",
    risk: "Low",
    explanation: "Natural organic acid used to control acidity, enhance flavor, and act as a mild preservative."
  },
  "soy lecithin": {
    category: "Emulsifier",
    risk: "Low",
    explanation: "Common soy-derived emulsifier that helps bind fats and water elements smoothly."
  },
  "lecithin": {
    category: "Emulsifier",
    risk: "Low",
    explanation: "Natural emulsifier that stabilizes mixtures and prevents fats from separating."
  },
  "xanthan gum": {
    category: "Thickener / Stabilizer",
    risk: "Low",
    explanation: "Polysaccharide used to thicken, stabilize, and emulsify food textures. Generally safe."
  },
  "carrageenan": {
    category: "Stabilizer",
    risk: "Moderate",
    explanation: "Thickener extracted from red seaweed. Controversial; some studies link it to digestive inflammation."
  },
  "aspartame": {
    category: "Artificial sweetener",
    risk: "Moderate",
    explanation: "Intense artificial low-calorie sweetener. Widely studied, best consumed in moderate amounts."
  },
  "sucralose": {
    category: "Artificial sweetener",
    risk: "Moderate",
    explanation: "Chlorinated artificial sweetener. Does not affect blood sugar but may impact gut microbiome health."
  },
  "acesulfame potassium": {
    category: "Artificial sweetener",
    risk: "Moderate",
    explanation: "General purpose calorie-free artificial sweetener often blended with aspartame or sucralose."
  },
  "high fructose corn syrup": {
    category: "Processed sweetener",
    risk: "High",
    explanation: "Highly processed corn syrup sweetener. High fructose content is linked to metabolic issues."
  },
  "palm oil": {
    category: "Refined oil",
    risk: "Moderate",
    explanation: "Commonly processed cooking oil high in saturated fats. Associated with cardiovascular risks."
  },
  "refined palm oil": {
    category: "Refined oil",
    risk: "Moderate",
    explanation: "Refined palm oil that has been heated to high temperatures. Highly saturated fat content."
  },
  "canola oil": {
    category: "Refined oil",
    risk: "Low to Moderate",
    explanation: "Common processed cooking oil with low saturated fats, but usually highly refined and deodorized."
  },
  "artificial flavor": {
    category: "Artificial additive",
    risk: "Moderate",
    explanation: "Synthetic flavor compounds designed to mimic natural tastes. Lacks whole-food nutrients."
  },
  "artificial colors": {
    category: "Color additive",
    risk: "Moderate",
    explanation: "Synthetic dyes used to color foods. Some are linked to behavioral changes in sensitive children."
  },
  "red 40": {
    category: "Synthetic dye",
    risk: "Moderate",
    explanation: "Widely used artificial red food dye. Some concerns exist regarding hyperactivity in kids."
  },
  "yellow 5": {
    category: "Synthetic dye",
    risk: "Moderate",
    explanation: "Artificial yellow food coloring. May trigger minor allergic or sensitivity reactions."
  },
  "sodium carbonate": {
    category: "Alkaline agent",
    risk: "Low",
    explanation: "Acidity regulator and raising agent. Used in ramen noodles to provide chewiness."
  },
  "salt": {
    category: "Mineral",
    risk: "Low to Moderate",
    explanation: "Essential mineral for fluid balance. Excess intake raises blood pressure and cardiovascular risk."
  },
  "sugar": {
    category: "Sweetener",
    risk: "Moderate to High",
    explanation: "Simple carbohydrate. Excess refined sugar intake is linked to obesity, diabetes, and heart disease."
  },
  "wheat flour": {
    category: "Grain",
    risk: "Low",
    explanation: "Standard cereal flour. Contains gluten, which should be avoided by individuals with celiac disease."
  }
};

export default function Home() {
  const [dietProfile, setDietProfile] = useState<"general" | "diabetic" | "heart" | "keto" | "vegan" | "gluten_free">("general");
  const [calorieLimit, setCalorieLimit] = useState<number>(2000);
  const [sodiumLimit, setSodiumLimit] = useState<number>(2300);
  const [sugarLimit, setSugarLimit] = useState<number>(50);
  const [scanStreak, setScanStreak] = useState<number>(0);
  const [barcodeInput, setBarcodeInput] = useState<string>("");
  const [barcodeLoading, setBarcodeLoading] = useState<boolean>(false);
  const [showProfileSelector, setShowProfileSelector] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<"landing" | "app">("landing");
  const [appTab, setAppTab] = useState<"scan" | "intake" | "glossary">("scan");
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [analysisData, setAnalysisData] = useState<any>(null);

  // Alternatives modal
  const [showAlternatives, setShowAlternatives] = useState<boolean>(false);

  // Comparison states
  const [compareTarget, setCompareTarget] = useState<ScanHistoryEntry | null>(null);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);

  // Sound effects state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Daily Intake Tracker state
  const [loggedServings, setLoggedServings] = useState<Array<{
    id: string;
    name: string;
    calories: number;
    sugar: number;
    sodium: number;
    timestamp: string;
  }>>([]);
  const [logFeedbackText, setLogFeedbackText] = useState<string | null>(null);

  // Glossary Search state
  const [glossaryQuery, setGlossaryQuery] = useState<string>("");
  const [glossaryResult, setGlossaryResult] = useState<any | null>(null);

  // Custom allergens list
  const [customAllergens, setCustomAllergens] = useState<string[]>([]);

  // Scan history
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>([]);
  const [showHistory, setShowHistory] = useState<boolean>(false);

  // ─── Auth State ──────────────────────────────────────────────────────────────
  const [authUser, setAuthUser] = useState<{
    id: number;
    email: string;
    username: string;
    dietary_profile: "general" | "diabetic" | "heart" | "keto" | "vegan" | "gluten_free";
    calorie_limit: number;
    sodium_limit: number;
    sugar_limit: number;
  } | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authUsername, setAuthUsername] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [authShowPassword, setAuthShowPassword] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Cloud history (from backend database)
  const [cloudHistory, setCloudHistory] = useState<any[]>([]);
  const [showCloudHistory, setShowCloudHistory] = useState<boolean>(false);
  const [cloudHistoryLoading, setCloudHistoryLoading] = useState<boolean>(false);

  // Chat state
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: "user" | "bot"; text: string }>>([
    {
      sender: "bot",
      text: "Hello! I am your NutrIQ AI Coach. Ask me anything about this product, such as its diabetic safety, ingredients, or suitability for weight loss."
    }
  ]);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);

  // Dashboard states
  const [selectedIngredient, setSelectedIngredient] = useState<any>(null);
  const [activeCoachTab, setActiveCoachTab] = useState<string>("actions");

  const chatEndRef = useRef<HTMLDivElement>(null);

  // ─── Effects ────────────────────────────────────────────────────────────────

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  // Load scan history, sound preferences, and auth from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(HISTORY_KEY);
      if (stored) {
        setScanHistory(JSON.parse(stored));
      }
      const storedSound = localStorage.getItem("nutriq_sound_enabled");
      if (storedSound !== null) {
        setSoundEnabled(storedSound === "true");
      }
      const storedServings = localStorage.getItem("nutriq_logged_servings");
      if (storedServings) {
        setLoggedServings(JSON.parse(storedServings));
      }
      const storedAllergens = localStorage.getItem("nutriq_user_allergens");
      if (storedAllergens) {
        setCustomAllergens(JSON.parse(storedAllergens));
      }
      // Restore auth session
      const storedToken = localStorage.getItem("nutriq_auth_token");
      const storedUser = localStorage.getItem("nutriq_auth_user");
      if (storedToken && storedUser) {
        setAuthToken(storedToken);
        const parsedUser = JSON.parse(storedUser);
        setAuthUser(parsedUser);
        if (parsedUser.dietary_profile) setDietProfile(parsedUser.dietary_profile);
        if (parsedUser.calorie_limit) setCalorieLimit(parsedUser.calorie_limit);
        if (parsedUser.sodium_limit) setSodiumLimit(parsedUser.sodium_limit);
        if (parsedUser.sugar_limit) setSugarLimit(parsedUser.sugar_limit);
        fetchUserProfile(storedToken);
        fetchCloudServings(storedToken);
      }
    } catch {
      // Ignore parse errors
    }
  }, []);

  // ─── API Sync Handlers ───────────────────────────────────────────────────────

  const fetchUserProfile = async (token: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const user = data.user;
        setAuthUser(user);
        setScanStreak(data.streak || 0);
        if (user.dietary_profile) setDietProfile(user.dietary_profile);
        if (user.calorie_limit) setCalorieLimit(user.calorie_limit);
        if (user.sodium_limit) setSodiumLimit(user.sodium_limit);
        if (user.sugar_limit) setSugarLimit(user.sugar_limit);
        localStorage.setItem("nutriq_auth_user", JSON.stringify(user));
      }
    } catch (err) {
      console.error("Failed to fetch user profile", err);
    }
  };

  const fetchCloudServings = async (token: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/servings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setLoggedServings(data.servings || []);
        localStorage.setItem("nutriq_logged_servings", JSON.stringify(data.servings || []));
      }
    } catch (err) {
      console.error("Failed to fetch cloud servings", err);
    }
  };

  const syncGuestServings = async (token: string, servings: any[]) => {
    for (const s of servings) {
      try {
        await fetch(`${API_BASE_URL}/servings`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: s.name,
            calories: s.calories,
            sugar: s.sugar,
            sodium: s.sodium,
          }),
        });
      } catch (err) {
        console.error("Failed to sync guest serving", err);
      }
    }
  };

  const handleSaveProfileAndGoals = async (profile: string, cal: number, sod: number, sug: number) => {
    // Local sync
    setDietProfile(profile as any);
    setCalorieLimit(cal);
    setSodiumLimit(sod);
    setSugarLimit(sug);

    if (!authToken) return;
    try {
      const res = await fetch(`${API_BASE_URL}/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          dietary_profile: profile,
          calorie_limit: cal,
          sodium_limit: sod,
          sugar_limit: sug,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setAuthUser(data.user);
        localStorage.setItem("nutriq_auth_user", JSON.stringify(data.user));
      } else {
        const data = await res.json();
        console.error(data.detail || "Failed to update profile.");
      }
    } catch (err) {
      console.error("Network error saving profile settings", err);
    }
  };

  // ─── Google Auth Effects & Handlers ──────────────────────────────────────────

  // Load Google Client SDK script on mount
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  const handleGoogleLoginSuccess = async (response: any) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: response.credential }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.detail || "Google authentication failed.");
        return;
      }
      // Persist session
      localStorage.setItem("nutriq_auth_token", data.access_token);
      localStorage.setItem("nutriq_auth_user", JSON.stringify(data.user));
      setAuthToken(data.access_token);
      setAuthUser(data.user);
      if (data.user.dietary_profile) setDietProfile(data.user.dietary_profile);
      if (data.user.calorie_limit) setCalorieLimit(data.user.calorie_limit);
      if (data.user.sodium_limit) setSodiumLimit(data.user.sodium_limit);
      if (data.user.sugar_limit) setSugarLimit(data.user.sugar_limit);
      
      // Sync guest servings to database, then reload servings
      if (loggedServings.length > 0) {
        await syncGuestServings(data.access_token, loggedServings);
      }
      fetchCloudServings(data.access_token);
      fetchUserProfile(data.access_token);
      setShowAuthModal(false);
    } catch (e: any) {
      setAuthError("Network error. Is the backend running?");
    } finally {
      setAuthLoading(false);
    }
  };

  // Initialize Google Sign-in button when auth modal is open
  useEffect(() => {
    let intervalId: any;
    if (showAuthModal) {
      const initGoogle = () => {
        if ((window as any).google) {
          const client_id = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "YOUR_GOOGLE_CLIENT_ID_PLACEHOLDER";
          try {
            (window as any).google.accounts.id.initialize({
              client_id: client_id,
              callback: handleGoogleLoginSuccess,
            });
            (window as any).google.accounts.id.renderButton(
              document.getElementById("google-login-btn-container"),
              { 
                theme: "outline", 
                size: "large", 
                width: 384, 
                text: "continue_with",
                shape: "pill"
              }
            );
            if (intervalId) clearInterval(intervalId);
          } catch (err) {
            console.error("Failed to render Google login button", err);
          }
        }
      };
      
      initGoogle();
      if (!(window as any).google) {
        intervalId = setInterval(initGoogle, 500);
      }
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [showAuthModal]);

  // ─── Auth Handlers ───────────────────────────────────────────────────────────

  const handleAuthSubmit = async () => {
    setAuthError(null);
    if (!authEmail.trim() || !authPassword.trim()) {
      setAuthError("Please fill in all required fields.");
      return;
    }
    if (authMode === "register" && !authUsername.trim()) {
      setAuthError("Please enter a username.");
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = authMode === "register" ? "/auth/register" : "/auth/login";
      const body: any = { email: authEmail, password: authPassword };
      if (authMode === "register") body.username = authUsername;

      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.detail || "Authentication failed.");
        return;
      }
      // Persist session
      localStorage.setItem("nutriq_auth_token", data.access_token);
      localStorage.setItem("nutriq_auth_user", JSON.stringify(data.user));
      setAuthToken(data.access_token);
      setAuthUser(data.user);
      if (data.user.dietary_profile) setDietProfile(data.user.dietary_profile);
      if (data.user.calorie_limit) setCalorieLimit(data.user.calorie_limit);
      if (data.user.sodium_limit) setSodiumLimit(data.user.sodium_limit);
      if (data.user.sugar_limit) setSugarLimit(data.user.sugar_limit);
      
      // Sync guest servings to database, then reload servings
      if (loggedServings.length > 0) {
        await syncGuestServings(data.access_token, loggedServings);
      }
      fetchCloudServings(data.access_token);

      fetchUserProfile(data.access_token);
      setShowAuthModal(false);
      setAuthEmail("");
      setAuthPassword("");
      setAuthUsername("");
    } catch (e: any) {
      setAuthError("Network error. Is the backend running?");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("nutriq_auth_token");
    localStorage.removeItem("nutriq_auth_user");
    localStorage.removeItem("nutriq_logged_servings");
    setAuthToken(null);
    setAuthUser(null);
    setScanStreak(0);
    setDietProfile("general");
    setCalorieLimit(2000);
    setSodiumLimit(2300);
    setSugarLimit(50);
    setCloudHistory([]);
    setShowCloudHistory(false);
    setLoggedServings([]);
  };

  const fetchCloudHistory = async () => {
    if (!authToken) return;
    setCloudHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/history`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) throw new Error("Failed to load history.");
      const data = await res.json();
      setCloudHistory(data.scans || []);
    } catch {
      setCloudHistory([]);
    } finally {
      setCloudHistoryLoading(false);
    }
  };

  const deleteCloudScan = async (scanId: number) => {
    if (!authToken) return;
    try {
      await fetch(`${API_BASE_URL}/history/${scanId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      });
      setCloudHistory((prev) => prev.filter((s) => s.id !== scanId));
    } catch {}
  };

  const playAudioAlert = (type: 'success' | 'warning' | 'click') => {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      
      const playTone = (freq: number, startTime: number, duration: number, toneType: OscillatorType = 'sine') => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = toneType;
        osc.frequency.setValueAtTime(freq, startTime);
        
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.12, startTime + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start(startTime);
        osc.stop(startTime + duration);
      };

      const now = ctx.currentTime;

      if (type === 'success') {
        playTone(261.63, now, 0.3);       // C4
        playTone(329.63, now + 0.07, 0.3); // E4
        playTone(392.00, now + 0.14, 0.3); // G4
        playTone(523.25, now + 0.21, 0.4); // C5
      } else if (type === 'warning') {
        playTone(220.00, now, 0.25, 'triangle');       // A3
        playTone(261.63, now + 0.05, 0.25, 'triangle'); // C4
        playTone(311.13, now + 0.1, 0.35, 'triangle');  // Eb4
      } else if (type === 'click') {
        playTone(750, now, 0.06);
      }
    } catch (e) {
      // Ignore audio errors
    }
  };

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const intConfidence = (val: any) => {
    if (!val) return 50;
    return Math.round(val * 100);
  };

  const calculateHealthScore = (data: any) => {
    if (!data) return 0;
    const prediction = data.ml_prediction?.risk_label || "Moderate Risk";
    const nutrition = data.normalized_nutrition || {};
    const features = data.ml_features || {};
    const ingredients = data.ingredients || [];

    let score = 100;
    if (prediction === "High Risk") score -= 30;
    else if (prediction === "Moderate Risk") score -= 15;
    if (features.high_sodium_flag) score -= 15;
    if (features.high_sugar_flag) score -= 15;
    if (features.high_calorie_flag) score -= 10;
    if (features.has_preservative) score -= 10;
    if (features.has_refined_oil) score -= 10;

    // Added Sugars deduction (-2 points per gram, normalized to 100g)
    const addedSugars = nutrition.added_sugars || 0;
    score -= Math.round(addedSugars * 2);

    const protein = nutrition.protein || 0;
    const fiber = nutrition.fiber || 0;
    if (protein >= 8) score += 10;
    if (fiber >= 3) score += 10;

    // Enforce score caps based on Random Forest risk prediction
    let maxLimit = 100;
    if (prediction === "High Risk") {
      maxLimit = 65;
    } else if (prediction === "Moderate Risk") {
      maxLimit = 80;
    }
    score = Math.min(maxLimit, score);

    // Apply Profile Penalties
    if (dietProfile === "vegan") {
      const nonVeganInIngredients = checkNonVegan(ingredients);
      if (nonVeganInIngredients.length > 0) {
        score -= 30;
      }
    } else if (dietProfile === "gluten_free") {
      const glutenInIngredients = checkGluten(ingredients);
      if (glutenInIngredients.length > 0) {
        score -= 30;
      }
    } else if (dietProfile === "diabetic") {
      if ((nutrition.sugar || 0) > 5) {
        score -= 20;
      }
      const hasHighGI = ingredients.some((ing: string) => {
        const l = ing.toLowerCase();
        return l.includes("maltodextrin") || l.includes("sugar") || l.includes("corn syrup") || l.includes("dextrose");
      });
      if (hasHighGI) {
        score -= 10;
      }
    } else if (dietProfile === "heart") {
      if ((nutrition.sodium || 0) > 300) {
        score -= 20;
      }
      if (features.has_refined_oil) {
        score -= 10;
      }
    } else if (dietProfile === "keto") {
      const netCarbs = (nutrition.total_carbs || 0) - (nutrition.fiber || 0);
      const servingSize = data.serving_info?.serving_size || 100;
      const netCarbsPerServing = (netCarbs * servingSize) / 100;
      if (netCarbsPerServing > 10) {
        score -= 20;
      }
      const hasSweeteners = ingredients.some((ing: string) => {
        const l = ing.toLowerCase();
        return l.includes("sugar") || l.includes("maltodextrin") || l.includes("honey") || l.includes("syrup");
      });
      if (hasSweeteners) {
        score -= 15;
      }
    }

    // Apply Custom Allergen Penalties
    const productAllergens = (data.allergens || []).map((a: string) => a.toLowerCase());
    const hasCustomAllergenConflict = productAllergens.some((a: string) => 
      customAllergens.map(ca => ca.toLowerCase()).includes(a)
    );
    if (hasCustomAllergenConflict) {
      score -= 30;
    }

    return Math.min(100, Math.max(8, score));
  };

  const getProfileWarnings = () => {
    if (!analysisData) return [];
    const nutrition = analysisData.normalized_nutrition || {};
    const ingredients = analysisData.ingredients || [];
    const features = analysisData.ml_features || {};

    const warnings: string[] = [];

    // Custom Allergen Checks
    const productAllergens = (analysisData.allergens || []).map((a: string) => a.toLowerCase());
    const matchedCustom = customAllergens.filter((a) =>
      productAllergens.includes(a.toLowerCase())
    );
    if (matchedCustom.length > 0) {
      warnings.push(`⚠️ Custom Allergen Alert: contains ${matchedCustom.join(", ")}`);
    }

    if (dietProfile === "vegan") {
      const nonVegan = checkNonVegan(ingredients);
      if (nonVegan.length > 0) {
        warnings.push(`Contains animal-derived ingredients: ${nonVegan.join(", ")}`);
      }
    } else if (dietProfile === "gluten_free") {
      const gluten = checkGluten(ingredients);
      if (gluten.length > 0) {
        warnings.push(`Contains gluten ingredients: ${gluten.join(", ")}`);
      }
    } else if (dietProfile === "diabetic") {
      if ((nutrition.sugar || 0) > 5) {
        warnings.push(`High sugar content (${nutrition.sugar}g/100g) for a diabetic profile (limit is 5g).`);
      }
      const highGI = ingredients.filter((ing: string) => {
        const l = ing.toLowerCase();
        return l.includes("maltodextrin") || l.includes("sugar") || l.includes("corn syrup") || l.includes("dextrose");
      });
      if (highGI.length > 0) {
        warnings.push(`Contains glycemic-spiking sweeteners: ${highGI.join(", ")}`);
      }
    } else if (dietProfile === "heart") {
      if ((nutrition.sodium || 0) > 300) {
        warnings.push(`High sodium content (${nutrition.sodium}mg/100g) for heart health limits (limit is 300mg).`);
      }
      if (features.has_refined_oil) {
        warnings.push(`Contains refined cooking oils high in saturated fats.`);
      }
    } else if (dietProfile === "keto") {
      const netCarbs = (nutrition.total_carbs || 0) - (nutrition.fiber || 0);
      const servingSize = analysisData.serving_info?.serving_size || 100;
      const netCarbsPerServing = (netCarbs * servingSize) / 100;
      if (netCarbsPerServing > 10) {
        warnings.push(`Net carbs are high (${netCarbsPerServing.toFixed(1)}g per ${servingSize}g serving). Recommended Keto limit is 10g.`);
      }
      const sugarGI = ingredients.filter((ing: string) => {
        const l = ing.toLowerCase();
        return l.includes("sugar") || l.includes("maltodextrin") || l.includes("honey") || l.includes("syrup");
      });
      if (sugarGI.length > 0) {
        warnings.push(`Contains non-keto sweeteners/syrups: ${sugarGI.join(", ")}`);
      }
    }

    return warnings;
  };

  const getComparisonSummary = (dataA: any, dataB: any) => {
    if (!dataA || !dataB) return "";
    const scoreA = calculateHealthScore(dataA);
    const scoreB = calculateHealthScore(dataB);
    const nutrA = dataA.normalized_nutrition || {};
    const nutrB = dataB.normalized_nutrition || {};
    const nameA = dataA.filename || "Active Scan";
    const nameB = dataB.filename || "Compare Target";

    const winner = scoreA >= scoreB ? nameA : nameB;
    const reasons: string[] = [];

    if ((nutrA.sugar || 0) < (nutrB.sugar || 0)) {
      reasons.push("lower sugar content");
    } else if ((nutrB.sugar || 0) < (nutrA.sugar || 0)) {
      reasons.push("lower sugar content");
    }

    if ((nutrA.sodium || 0) < (nutrB.sodium || 0)) {
      reasons.push("lower sodium levels");
    } else if ((nutrB.sodium || 0) < (nutrA.sodium || 0)) {
      reasons.push("lower sodium levels");
    }

    if ((nutrA.fiber || 0) > (nutrB.fiber || 0)) {
      reasons.push("higher dietary fiber");
    } else if ((nutrB.fiber || 0) > (nutrA.fiber || 0)) {
      reasons.push("higher dietary fiber");
    }

    if ((nutrA.protein || 0) > (nutrB.protein || 0)) {
      reasons.push("higher protein value");
    } else if ((nutrB.protein || 0) > (nutrA.protein || 0)) {
      reasons.push("higher protein value");
    }

    const reasonText = reasons.length > 0 ? ` due to its ${reasons.slice(0, 3).join(", ")}` : "";
    return `We recommend ${winner} (${Math.max(scoreA, scoreB)}/100) over the alternative option (${Math.min(scoreA, scoreB)}/100)${reasonText}.`;
  };

  const groupIngredients = (insights: any[]) => {
    const groups = {
      sweeteners: [] as any[],
      fats: [] as any[],
      additives: [] as any[],
      whole: [] as any[],
    };

    for (const insight of insights) {
      const name = insight.ingredient.toLowerCase();
      const cat = insight.category.toLowerCase();
      
      if (
        cat.includes("sweetener") || 
        cat.includes("carb") || 
        name.includes("sugar") || 
        name.includes("maltodextrin") || 
        name.includes("dextrose") || 
        name.includes("syrup")
      ) {
        groups.sweeteners.push(insight);
      } else if (
        cat.includes("oil") || 
        cat.includes("fat") || 
        name.includes("oil") || 
        name.includes("fat") || 
        name.includes("shortening") || 
        name.includes("butter")
      ) {
        groups.fats.push(insight);
      } else if (
        cat.includes("preservative") || 
        cat.includes("additive") || 
        cat.includes("flavor") || 
        cat.includes("color") || 
        cat.includes("emulsifier") || 
        cat.includes("thickener") || 
        cat.includes("stabilizer") || 
        cat.includes("dye") || 
        name.includes("benzoate") || 
        name.includes("sorbate") || 
        name.includes("glutamate") || 
        name.includes("msg") || 
        name.includes("lecithin") || 
        name.includes("carbonate") || 
        name.includes("gum")
      ) {
        groups.additives.push(insight);
      } else {
        groups.whole.push(insight);
      }
    }

    return groups;
  };

  const getScoreColor = (score: number) => {
    if (score >= 70) return "text-emerald-500 stroke-emerald-500";
    if (score >= 40) return "text-amber-500 stroke-amber-500";
    return "text-rose-500 stroke-rose-500";
  };

  const getRiskColor = (risk: string) => {
    const r = risk.toLowerCase();
    if (r.includes("low")) return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    if (r.includes("moderate") || r.includes("unknown")) return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    return "bg-rose-500/10 text-rose-400 border-rose-500/20";
  };

  const getRiskIcon = (risk: string) => {
    const r = risk.toLowerCase();
    if (r.includes("low")) return <CheckCircle className="w-4 h-4 text-emerald-400" />;
    if (r.includes("moderate") || r.includes("unknown")) return <Info className="w-4 h-4 text-amber-400" />;
    return <AlertTriangle className="w-4 h-4 text-rose-400" />;
  };

  const getRiskBadgeColor = (risk: string) => {
    const r = risk.toLowerCase();
    if (r.includes("low")) return "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20";
    if (r.includes("moderate")) return "bg-amber-500/15 text-amber-400 border border-amber-500/20";
    return "bg-rose-500/15 text-rose-400 border border-rose-500/20";
  };

  // ─── Scan History ─────────────────────────────────────────────────────────

  const saveToHistory = (data: any, preview: string | null) => {
    const score = calculateHealthScore(data);
    const entry: ScanHistoryEntry = {
      id: Date.now().toString(),
      filename: data.filename || "Unknown",
      scannedAt: new Date().toISOString(),
      riskLabel: data.ml_prediction?.risk_label || "Unknown",
      confidence: data.ml_prediction?.confidence || 0,
      healthScore: score,
      data,
      previewUrl: preview,
    };

    setScanHistory((prev) => {
      const updated = [entry, ...prev].slice(0, MAX_HISTORY);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // Sound feedback based on safety score and active profile warnings
    const nonVegan = checkNonVegan(data.ingredients || []).length > 0;
    const gluten = checkGluten(data.ingredients || []).length > 0;
    const allergens = (data.allergens || []).length > 0;
    const isDiabeticAlert = dietProfile === "diabetic" && ((data.normalized_nutrition?.sugar || 0) > 5);
    const isHeartAlert = dietProfile === "heart" && ((data.normalized_nutrition?.sodium || 0) > 300);

    const productAllergens = (data.allergens || []).map((a: string) => a.toLowerCase());
    const hasCustomAllergen = customAllergens.some((a) => productAllergens.includes(a.toLowerCase()));

    const hasProfileConflict = (dietProfile === "vegan" && nonVegan) ||
                               (dietProfile === "gluten_free" && gluten) ||
                               isDiabeticAlert ||
                               isHeartAlert ||
                               hasCustomAllergen;

    if (score >= 60 && !allergens && !hasProfileConflict) {
      playAudioAlert("success");
    } else {
      playAudioAlert("warning");
    }
  };

  const loadFromHistory = (entry: ScanHistoryEntry) => {
    setAnalysisData(entry.data);
    setFilePreview(entry.previewUrl);
    setSelectedIngredient(
      entry.data.ingredient_insights?.[0] || null
    );
    setChatMessages([
      {
        sender: "bot",
        text: `Restored scan: "${entry.filename}". The ML model predicts this as: "${entry.riskLabel}" (Confidence: ${intConfidence(entry.confidence)}%). How can I help?`
      }
    ]);
    setShowHistory(false);
    setActiveView("app");
  };

  const clearHistory = () => {
    setScanHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {}
  };

  // ─── Daily Intake Tracker & Budget ───────────────────────────────────────

  const getTodayTotals = () => {
    const todayStr = new Date().toDateString();
    let calories = 0;
    let sugar = 0;
    let sodium = 0;
    
    loggedServings.forEach((s) => {
      if (new Date(s.timestamp).toDateString() === todayStr) {
        calories += s.calories;
        sugar += s.sugar;
        sodium += s.sodium;
      }
    });

    return {
      calories,
      sugar: Number(sugar.toFixed(1)),
      sodium,
    };
  };

  const handleLogServing = async () => {
    if (!analysisData) return;
    const nutrition = analysisData.normalized_nutrition || {};
    const servingInfo = analysisData.serving_info || {};
    const servingSize = servingInfo.serving_size || 100;
    
    const factor = servingSize / 100;
    const caloriesVal = Math.round((nutrition.calories || 0) * factor);
    const sugarVal = Number(((nutrition.sugar || 0) * factor).toFixed(1));
    const sodiumVal = Math.round((nutrition.sodium || 0) * factor);

    const servingName = analysisData.filename || "Scanned Food";

    if (authToken) {
      try {
        const res = await fetch(`${API_BASE_URL}/servings`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`
          },
          body: JSON.stringify({
            name: servingName,
            calories: caloriesVal,
            sugar: sugarVal,
            sodium: sodiumVal
          })
        });
        if (res.ok) {
          const data = await res.json();
          const newServing = data.serving;
          setLoggedServings((prev) => {
            const updated = [newServing, ...prev];
            localStorage.setItem("nutriq_logged_servings", JSON.stringify(updated));
            return updated;
          });
        }
      } catch (err) {
        console.error("Failed to log serving to cloud", err);
      }
    } else {
      const newServing = {
        id: Date.now().toString(),
        name: servingName,
        calories: caloriesVal,
        sugar: sugarVal,
        sodium: sodiumVal,
        timestamp: new Date().toISOString(),
      };

      setLoggedServings((prev) => {
        const updated = [newServing, ...prev];
        try {
          localStorage.setItem("nutriq_logged_servings", JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }

    playAudioAlert("success");
    setLogFeedbackText(`Logged 1 serving (${servingSize}${servingInfo.unit || "g"}) of ${servingName}!`);
    setTimeout(() => setLogFeedbackText(null), 4000);
  };

  const handleResetIntake = async () => {
    if (authToken) {
      try {
        const res = await fetch(`${API_BASE_URL}/servings`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (res.ok) {
          setLoggedServings([]);
          localStorage.setItem("nutriq_logged_servings", JSON.stringify([]));
        }
      } catch (err) {
        console.error("Failed to reset servings in cloud", err);
      }
    } else {
      setLoggedServings([]);
      try {
        localStorage.setItem("nutriq_logged_servings", JSON.stringify([]));
      } catch {}
    }
  };

  const handleDeleteServing = async (servingId: string) => {
    if (authToken) {
      try {
        const res = await fetch(`${API_BASE_URL}/servings/${servingId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${authToken}` }
        });
        if (res.ok) {
          setLoggedServings((prev) => {
            const updated = prev.filter((s) => s.id !== servingId);
            localStorage.setItem("nutriq_logged_servings", JSON.stringify(updated));
            return updated;
          });
        }
      } catch (err) {
        console.error("Failed to delete serving in cloud", err);
      }
    } else {
      setLoggedServings((prev) => {
        const updated = prev.filter((s) => s.id !== servingId);
        try {
          localStorage.setItem("nutriq_logged_servings", JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }
    playAudioAlert("click");
  };


  // ─── Ingredient Glossary Search ──────────────────────────────────────────

  const handleGlossarySearch = (query: string) => {
    if (!authUser) {
      setShowAuthModal(true);
      setAuthMode("login");
      return;
    }
    setGlossaryQuery(query);
    if (!query.trim()) {
      setGlossaryResult(null);
      return;
    }

    const cleanQuery = query.toLowerCase().trim();
    
    let matchedKey = Object.keys(INGREDIENT_KNOWLEDGE).find(
      (k) => k === cleanQuery
    );

    if (!matchedKey) {
      matchedKey = Object.keys(INGREDIENT_KNOWLEDGE).find(
        (k) => k.includes(cleanQuery) || cleanQuery.includes(k)
      );
    }

    if (matchedKey) {
      const entry = INGREDIENT_KNOWLEDGE[matchedKey];
      let swaps: string[] = [];
      let swapReason = "";
      
      const altMatch = INGREDIENT_ALTERNATIVES[matchedKey] || 
                       Object.entries(INGREDIENT_ALTERNATIVES).find(([k]) => matchedKey!.includes(k) || k.includes(matchedKey!))?.[1];
      if (altMatch) {
        swaps = altMatch.swaps;
        swapReason = altMatch.reason;
      }

      setGlossaryResult({
        name: matchedKey,
        category: entry.category,
        risk: entry.risk,
        explanation: entry.explanation,
        swaps,
        swapReason,
      });
    } else {
      setGlossaryResult({
        name: query,
        notFound: true,
      });
    }
  };

  const renderDailyNutritionLog = () => {
    const totals = getTodayTotals();
    const calPct = Math.min(100, (totals.calories / calorieLimit) * 100);
    const sugPct = Math.min(100, (totals.sugar / sugarLimit) * 100);
    const sodPct = Math.min(100, (totals.sodium / sodiumLimit) * 100);

    let feedback = "Your nutrition budget is within healthy limits for today.";
    let feedbackType: "info" | "warning" | "danger" = "info";

    if (totals.sugar > sugarLimit || totals.sodium > sodiumLimit || totals.calories > calorieLimit) {
      feedback = "⚠️ Budget exceeded! Choose low-sugar/low-sodium whole foods for the rest of the day.";
      feedbackType = "danger";
    } else if (totals.sugar > (sugarLimit * 0.8) || totals.sodium > (sodiumLimit * 0.8)) {
      feedback = "⚠️ Approaching daily sugar or sodium limits. Watch out for processed snacks.";
      feedbackType = "warning";
    }

    return (
      <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-5 flex flex-col gap-4 text-left">
        <div className="flex items-center justify-between border-b border-zinc-850 pb-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-sm text-zinc-200">Daily Nutrition Budget</h3>
          </div>
          {loggedServings.length > 0 && (
            <button
              onClick={handleResetIntake}
              className="text-[10px] text-zinc-500 hover:text-rose-400 transition-colors flex items-center gap-1 font-semibold"
            >
              <Trash2 className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        {loggedServings.length === 0 ? (
          <div className="py-4 text-center text-xs text-zinc-500 italic">
            No servings logged today. Use the "Log Serving" button on any scan to track your daily budget.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-zinc-400">Calories</span>
                <span className="text-zinc-200">{totals.calories} / {calorieLimit} kcal</span>
              </div>
              <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden border border-zinc-850">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${calPct > 100 ? "bg-rose-500" : "bg-emerald-500"}`}
                  style={{ width: `${calPct}%` }}
                ></div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-zinc-400">Sugars</span>
                <span className="text-zinc-200">{totals.sugar} / {sugarLimit} g</span>
              </div>
              <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden border border-zinc-850">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${sugPct > 80 ? "bg-rose-500" : sugPct > 50 ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${sugPct}%` }}
                ></div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-zinc-400">Sodium</span>
                <span className="text-zinc-200">{totals.sodium} / {sodiumLimit} mg</span>
              </div>
              <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden border border-zinc-850">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${sodPct > 80 ? "bg-rose-500" : sodPct > 50 ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${sodPct}%` }}
                ></div>
              </div>
            </div>

            <div className={`p-3 rounded-lg border text-xs leading-relaxed ${
              feedbackType === "danger"
                ? "bg-rose-500/10 border-rose-500/20 text-rose-300"
                : feedbackType === "warning"
                ? "bg-amber-500/10 border-amber-500/20 text-amber-300"
                : "bg-zinc-950 border-zinc-900 text-zinc-400"
            }`}>
              {feedback}
            </div>

            <div className="mt-1">
              <div className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider mb-2">Today's Servings</div>
              <div className="flex flex-col gap-1.5 max-h-32 overflow-y-auto pr-1">
                {loggedServings
                  .filter((s) => new Date(s.timestamp).toDateString() === new Date().toDateString())
                  .map((s) => (
                    <div key={s.id} className="flex justify-between items-center text-xs p-2 rounded bg-zinc-950 border border-zinc-900/60 group">
                      <div className="truncate pr-2 w-1/2">
                        <div className="font-semibold text-zinc-300 truncate">{s.name}</div>
                        <div className="text-[10px] text-zinc-500">{new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-zinc-450 font-mono">
                          {s.calories} kcal | {s.sugar}g S | {s.sodium}mg Na
                        </span>
                        <button
                          onClick={() => handleDeleteServing(s.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Delete serving"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const formatHistoryTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMin / 60);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    return d.toLocaleDateString();
  };

  // ─── File Handling ────────────────────────────────────────────────────────

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!authUser) {
      setShowAuthModal(true);
      setAuthMode("login");
      return;
    }
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      setFilePreview(URL.createObjectURL(selected));
      setAnalysisData(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!authUser) {
      setShowAuthModal(true);
      setAuthMode("login");
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const selected = e.dataTransfer.files[0];
      setFile(selected);
      setFilePreview(URL.createObjectURL(selected));
      setAnalysisData(null);
    }
  };

  // ─── Sample Data ──────────────────────────────────────────────────────────

  const sampleData = {
    filename: "organic_wholesome_granola.jpg",
    ocr_confidence: {
      warning: false,
      message: "OCR confidence acceptable."
    },
    cleaned_text: "nutrition facts serving size: 100g, energy: 420 calories, protein: 10g, total fat: 16g, total carbs: 62g, sugar: 12g, added sugars: 6g, sodium: 80mg, fiber: 8g. ingredients: organic rolled oats, organic honey, organic coconut oil, organic pumpkin seeds, organic almonds, organic chia seeds, organic sunflower seeds, sea salt, vanilla extract.",
    nutrition_data: {
      calories: 420,
      protein: 10,
      sodium: 80,
      sugar: 12,
      added_sugars: 6,
      total_fat: 16,
      total_carbs: 62,
      fiber: 8
    },
    ingredients: [
      "Organic rolled oats",
      "Organic honey",
      "Organic coconut oil",
      "Organic pumpkin seeds",
      "Organic almonds",
      "Organic chia seeds",
      "Organic sunflower seeds",
      "Sea salt",
      "Vanilla extract"
    ],
    allergens: [
      "tree nuts"
    ],
    ingredient_insights: [
      {
        ingredient: "Organic rolled oats",
        category: "Whole grain",
        risk: "Low",
        explanation: "Excellent source of complex carbohydrates and soluble fiber (beta-glucan)."
      },
      {
        ingredient: "Organic honey",
        category: "Natural sweetener",
        risk: "Low to Moderate",
        explanation: "Unrefined sweetener, but still raises blood glucose; consume in moderation."
      },
      {
        ingredient: "Organic coconut oil",
        category: "Fats",
        risk: "Low",
        explanation: "Source of medium-chain triglycerides (MCTs). Stable cooking fat."
      },
      {
        ingredient: "Organic almonds",
        category: "Tree nuts",
        risk: "Low",
        explanation: "High in monounsaturated fats, protein, vitamin E, and fiber."
      },
      {
        ingredient: "Organic chia seeds",
        category: "Seeds",
        risk: "Low",
        explanation: "Rich in omega-3 fatty acids, antioxidants, protein, and soluble fiber."
      }
    ],
    serving_info: {
      serving_size: 50,
      unit: "g",
      reference: "50g"
    },
    normalized_nutrition: {
      calories: 420,
      protein: 10,
      sodium: 80,
      sugar: 12,
      added_sugars: 6,
      total_fat: 16,
      total_carbs: 62,
      fiber: 8
    },
    validation: {
      is_valid: true,
      message: "Nutrition data sufficient."
    },
    ml_features: {
      calories: 420,
      protein: 10,
      sodium: 80,
      sugar: 12,
      added_sugars: 6,
      total_fat: 16,
      total_carbs: 62,
      fiber: 8,
      ingredient_count: 9,
      allergen_count: 1,
      has_preservative: 0,
      has_emulsifier: 0,
      has_artificial_sweetener: 0,
      has_processed_carbs: 0,
      has_refined_oil: 0,
      has_flavor_enhancer: 0,
      has_artificial_additive: 0,
      high_sodium_flag: 0,
      high_sugar_flag: 0,
      high_calorie_flag: 1
    },
    ml_prediction: {
      risk_label: "Low Risk",
      confidence: 0.95,
      probabilities: {
        "High Risk": 0.01,
        "Moderate Risk": 0.04,
        "Low Risk": 0.95
      }
    },
    decision_coaching: {
      risk_summary: "This product consists of organic whole grains, seeds, natural unrefined sweeteners, and healthy fats. It is low in sodium and high in fiber and protein.",
      smart_actions: [
        "Great choice for a balanced breakfast or snack.",
        "Mind your portion size as granola is calorie-dense.",
        "Pair with unsweetened yogurt or milk to add calcium and additional protein."
      ],
      portion_guidance: [
        "A standard portion is 50g (about 1/2 cup) to maintain calorie targets."
      ],
      pairing_suggestions: [
        "Pair with high-protein Greek yogurt or almond milk.",
        "Add fresh berries (blueberries, raspberries) for extra antioxidants."
      ],
      timing_guidance: [
        "Excellent pre-workout fuel due to sustained energy from complex carbohydrates."
      ],
      healthier_swaps: [
        "This product is already a highly rated clean-label option."
      ],
      after_eating_support: [
        "No special post-consumption actions needed."
      ],
      ingredient_watchouts: [
        "Contains almonds and coconut oil (tree nut allergen warning)"
      ],
      positive_signals: [
        "High fiber (8g per 100g) supports gut health",
        "High protein (10g per 100g) aids satiety",
        "Very low sodium (80mg per 100g)"
      ],
      consumption_frequency_advice: [
        "Suitable for daily consumption within your personal calorie limits."
      ],
      disclaimer: "Nutriq provides educational food insights only and does not replace professional medical advice."
    }
  };

  // ─── Analysis Runner ──────────────────────────────────────────────────────

  const runAnalysis = async (useDemo: boolean = false) => {
    if (!useDemo && !authUser) {
      setShowAuthModal(true);
      setAuthMode("login");
      return;
    }
    setLoading(true);
    setScanProgress(5);

    const interval = setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 95) {
          clearInterval(interval);
          return 95;
        }
        return prev + Math.floor(Math.random() * 15) + 5;
      });
    }, 200);

    if (useDemo) {
      setTimeout(() => {
        clearInterval(interval);
        setScanProgress(100);
        setTimeout(() => {
          setAnalysisData(sampleData);
          setLoading(false);
          if (sampleData.ingredient_insights.length > 0) {
            setSelectedIngredient(sampleData.ingredient_insights[0]);
          }
          setChatMessages([
            {
              sender: "bot",
              text: `Hello! I have loaded the analysis for ${sampleData.filename}. The Random Forest model predicts this as: ${sampleData.ml_prediction.risk_label}. How can I assist you today?`
            }
          ]);
          saveToHistory(sampleData, null);
        }, 300);
      }, 2000);
      return;
    }

    if (!file) {
      clearInterval(interval);
      setLoading(false);
      alert("Please upload a file first.");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("file", file);

      const ocrHeaders: Record<string, string> = {};
      if (authToken) {
        ocrHeaders["Authorization"] = `Bearer ${authToken}`;
      }
      const response = await fetch(`${API_BASE_URL}/ocr`, {
        method: "POST",
        headers: ocrHeaders,
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to scan label from server.");
      }

      const data = await response.json();
      clearInterval(interval);
      setScanProgress(100);

      setTimeout(() => {
        setAnalysisData(data);
        setLoading(false);
        if (data.ingredient_insights && data.ingredient_insights.length > 0) {
          setSelectedIngredient(data.ingredient_insights[0]);
        } else if (data.ingredients && data.ingredients.length > 0) {
          setSelectedIngredient({ ingredient: data.ingredients[0], category: "Standard", risk: "Unknown", explanation: "Analyzed ingredient." });
        }
        setChatMessages([
          {
            sender: "bot",
            text: `Hello! I have analyzed the label of "${data.filename}". The Random Forest classifier predicts this as: "${data.ml_prediction.risk_label}" (Confidence: ${intConfidence(data.ml_prediction.confidence)}%). Let me know if you have any questions!`
          }
        ]);
        saveToHistory(data, filePreview);
      }, 300);

    } catch (err: any) {
      clearInterval(interval);
      setLoading(false);
      alert(`Backend Analysis Error: ${err.message || err}. Loading fallback demo data...`);
      setAnalysisData(sampleData);
      if (sampleData.ingredient_insights.length > 0) {
        setSelectedIngredient(sampleData.ingredient_insights[0]);
      }
      saveToHistory(sampleData, filePreview);
    }
  };

  const handleBarcodeLookup = async (barcodeToSearch?: string) => {
    if (!authUser) {
      setShowAuthModal(true);
      setAuthMode("login");
      return;
    }
    const code = barcodeToSearch || barcodeInput.trim();
    if (!code) {
      alert("Please enter a valid barcode.");
      return;
    }
    if (!/^\d+$/.test(code)) {
      alert("Barcode must contain numbers only.");
      return;
    }
    setBarcodeLoading(true);
    setLoading(true);
    setScanProgress(15);
    
    const interval = setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return 90;
        }
        return prev + 10;
      });
    }, 150);

    try {
      const barcodeHeaders: Record<string, string> = {};
      if (authToken) {
        barcodeHeaders["Authorization"] = `Bearer ${authToken}`;
      }
      const response = await fetch(`${API_BASE_URL}/barcode/${code}`, {
        headers: barcodeHeaders,
      });

      clearInterval(interval);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Barcode not found or API error.");
      }

      const data = await response.json();
      setScanProgress(100);

      setTimeout(() => {
        setAnalysisData(data);
        setLoading(false);
        setBarcodeLoading(false);
        setBarcodeInput("");
        if (data.ingredient_insights && data.ingredient_insights.length > 0) {
          setSelectedIngredient(data.ingredient_insights[0]);
        } else if (data.ingredients && data.ingredients.length > 0) {
          setSelectedIngredient({ ingredient: data.ingredients[0], category: "Standard", risk: "Unknown", explanation: "Analyzed ingredient." });
        }
        setChatMessages([
          {
            sender: "bot",
            text: `Hello! I have fetched and analyzed product details for barcode "${code}" (${data.filename}). The ML model predicts this as: "${data.ml_prediction.risk_label}" (Confidence: ${intConfidence(data.ml_prediction.confidence)}%). Ask me any questions!`
          }
        ]);
        saveToHistory(data, null);
      }, 300);

    } catch (err: any) {
      clearInterval(interval);
      setLoading(false);
      setBarcodeLoading(false);
      alert(`Barcode Lookup Error: ${err.message || err}`);
    }
  };

  // ─── Chat Handler ─────────────────────────────────────────────────────────

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userMsg = chatInput.trim();
    setChatMessages((prev) => [...prev, { sender: "user", text: userMsg }]);
    setChatInput("");
    setChatLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMsg,
          context: {
            ...analysisData,
            user_profile: dietProfile,
          },
        }),
      });

      if (!response.ok) {
        throw new Error("Chat service unavailable.");
      }

      const data = await response.json();
      setChatMessages((prev) => [...prev, { sender: "bot", text: data.reply }]);
    } catch (err: any) {
      setTimeout(() => {
        let reply = "";
        const m = userMsg.toLowerCase();
        if (m.includes("weight") || m.includes("diet")) {
          reply = `Based on the local classifier, this product is marked as ${analysisData?.ml_prediction?.risk_label || "High Risk"}. With ${analysisData?.normalized_nutrition?.calories || 380} kcal and ${analysisData?.normalized_nutrition?.total_fat || 14}g fat per 100g, it is calorie-dense. I would suggest fresher, lower calorie alternatives for weight management.`;
        } else if (m.includes("diabetic") || m.includes("sugar")) {
          reply = `This product lists ${analysisData?.normalized_nutrition?.sugar || 4}g of sugars per 100g, which is low/moderate. However, it contains maltodextrin (glycemic index > 100), which triggers strong insulin releases. Diabetics should consume with caution.`;
        } else if (m.includes("sodium") || m.includes("salt")) {
          reply = `The sodium level is ${analysisData?.normalized_nutrition?.sodium || 890}mg per 100g, which is extremely high (nearly 40% of the maximum daily allowance in a single portion). This can cause water retention and spike blood pressure.`;
        } else {
          reply = `This product is predicted as a "${analysisData?.ml_prediction?.risk_label || "High Risk"}" food option. Let me know if you would like info on ingredients, preservatives, or pairing suggestions!`;
        }
        setChatMessages((prev) => [...prev, { sender: "bot", text: reply }]);
      }, 800);
    } finally {
      setChatLoading(false);
    }
  };

  const handleLaunchSample = () => {
    setActiveView("app");
    setFile(null);
    setFilePreview(null);
    runAnalysis(true);
  };

  // ─── Alternatives & Report ────────────────────────────────────────────────

  // Find alternatives for risky ingredients in this scan
  const getIngredientAlternatives = () => {
    if (!analysisData) return [];
    const insights = analysisData.ingredient_insights || [];
    const results: Array<{
      ingredient: string;
      risk: string;
      swaps: string[];
      reason: string;
    }> = [];

    for (const insight of insights) {
      const key = insight.ingredient.toLowerCase();
      // Try exact match first, then partial match
      let match = INGREDIENT_ALTERNATIVES[key];
      if (!match) {
        for (const [k, v] of Object.entries(INGREDIENT_ALTERNATIVES)) {
          if (key.includes(k) || k.includes(key.split(" ")[0])) {
            match = v;
            break;
          }
        }
      }
      // Only include if the ingredient is not Low risk
      if (match && !insight.risk.toLowerCase().startsWith("low")) {
        results.push({
          ingredient: insight.ingredient,
          risk: insight.risk,
          swaps: match.swaps,
          reason: match.reason,
        });
      }
    }
    return results;
  };

  // Generate and download a styled HTML report
  const generateReport = () => {
    if (!analysisData) return;
    const nutrition = analysisData.normalized_nutrition || {};
    const score = calculateHealthScore(analysisData);
    const prediction = analysisData.ml_prediction?.risk_label || "Unknown";
    const confidence = intConfidence(analysisData.ml_prediction?.confidence);
    const coaching = analysisData.decision_coaching || {};
    const now = new Date().toLocaleString();

    const riskColor = prediction.includes("High")
      ? "#f87171"
      : prediction.includes("Moderate")
      ? "#fbbf24"
      : "#34d399";

    const scoreColor = score >= 70 ? "#34d399" : score >= 40 ? "#fbbf24" : "#f87171";

    const nutritionRows = [
      ["Energy", nutrition.calories, "kcal", 2000],
      ["Total Carbohydrates", nutrition.total_carbs, "g", 275],
      ["Total Fats", nutrition.total_fat, "g", 78],
      ["Protein", nutrition.protein, "g", 50],
      ["Sugars", nutrition.sugar, "g", 50],
      ["Sodium", nutrition.sodium, "mg", 2300],
      ["Dietary Fiber", nutrition.fiber, "g", 28],
    ]
      .map(([label, val, unit, dv]) => {
        const pct = Math.round(((val as number) / (dv as number)) * 100);
        const danger = pct > 80;
        return `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a;color:#a1a1aa">${label}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a;text-align:right;font-weight:600;color:#f4f4f5">${val ?? "N/A"} ${unit}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a;text-align:right">
            <span style="background:${danger ? "#450a0a" : "#052e16"};color:${danger ? "#f87171" : "#86efac"};padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700">${pct}% DV</span>
          </td>
        </tr>`;
      })
      .join("");

    const ingredientRows = (analysisData.ingredient_insights || [])
      .map((i: any) => {
        const rc = i.risk.toLowerCase().includes("low")
          ? "#052e16"
          : i.risk.toLowerCase().includes("moderate")
          ? "#431407"
          : "#450a0a";
        const tc = i.risk.toLowerCase().includes("low")
          ? "#86efac"
          : i.risk.toLowerCase().includes("moderate")
          ? "#fdba74"
          : "#f87171";
        return `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a;color:#f4f4f5;font-weight:600">${i.ingredient}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:12px">${i.category}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a">
            <span style="background:${rc};color:${tc};padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700">${i.risk}</span>
          </td>
          <td style="padding:8px 12px;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:12px">${i.explanation}</td>
        </tr>`;
      })
      .join("");

    const actionsList = (coaching.smart_actions || [])
      .map((a: string) => `<li style="margin-bottom:6px;color:#a1a1aa">${a}</li>`)
      .join("");

    const swapsList = (coaching.healthier_swaps || [])
      .map((s: string) => `<li style="margin-bottom:6px;color:#a1a1aa">${s}</li>`)
      .join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>NutrIQ Report — ${analysisData.filename}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; background: #09090b; color: #f4f4f5; padding: 40px; max-width: 900px; margin: 0 auto; }
    h1 { font-size: 28px; font-weight: 800; background: linear-gradient(to right, #fff, #a1a1aa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    h2 { font-size: 16px; font-weight: 700; color: #34d399; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 14px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #27272a; padding-bottom: 24px; margin-bottom: 32px; }
    .meta { font-size: 12px; color: #71717a; margin-top: 8px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; border: 1px solid; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 24px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    thead th { text-align: left; padding: 8px 12px; color: #71717a; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #3f3f46; }
    .score-circle { width: 80px; height: 80px; border-radius: 50%; border: 6px solid ${scoreColor}; display: flex; align-items: center; justify-content: center; flex-direction: column; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #27272a; font-size: 11px; color: #52525b; text-align: center; }
    @media print { body { background: white; color: black; } .card { border-color: #e4e4e7; background: #fafafa; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>🟢 Nutr<span style="color:#10b981;font-weight:900;font-size:1.15em">IQ</span> AI — Food Safety Report</h1>
      <div class="meta">File: <strong>${analysisData.filename}</strong> &nbsp;|&nbsp; Generated: ${now}</div>
      <div style="margin-top:12px">
        <span class="badge" style="color:${riskColor};border-color:${riskColor}20;background:${riskColor}12">${prediction}</span>
        &nbsp;
        <span style="font-size:12px;color:#71717a">ML Confidence: <strong style="color:#f4f4f5">${confidence}%</strong></span>
      </div>
    </div>
    <div class="score-circle">
      <span style="font-size:24px;font-weight:800;color:${scoreColor}">${score}</span>
      <span style="font-size:9px;color:#71717a;text-transform:uppercase;letter-spacing:0.05em">Score</span>
    </div>
  </div>

  <div class="card">
    <h2>Nutritional Values (per 100g)</h2>
    <table>
      <thead><tr><th>Nutrient</th><th style="text-align:right">Amount</th><th style="text-align:right">% Daily Value</th></tr></thead>
      <tbody>${nutritionRows}</tbody>
    </table>
  </div>

  ${(analysisData.allergens || []).length > 0 ? `
  <div class="card" style="border-color:#7f1d1d;background:#1c0a0a">
    <h2 style="color:#f87171">⚠ Allergen Warning</h2>
    <p style="font-size:13px;color:#fca5a5">${analysisData.allergens.join(", ")}</p>
    <p style="font-size:11px;color:#ef4444;margin-top:8px">Individuals with sensitivities should avoid this product.</p>
  </div>` : ""}

  <div class="card">
    <h2>Ingredient Analysis</h2>
    <table>
      <thead><tr><th>Ingredient</th><th>Category</th><th>Risk Level</th><th>Notes</th></tr></thead>
      <tbody>${ingredientRows}</tbody>
    </table>
  </div>

  ${actionsList ? `
  <div class="card">
    <h2>Smart Actions</h2>
    <ul style="padding-left:18px;font-size:13px">${actionsList}</ul>
  </div>` : ""}

  ${swapsList ? `
  <div class="card">
    <h2>Healthier Product Swaps</h2>
    <ul style="padding-left:18px;font-size:13px">${swapsList}</ul>
  </div>` : ""}

  <div class="footer">
    ${coaching.disclaimer || "NutrIQ provides educational food insights only and does not replace professional medical advice."}
    <br/>Generated by NutrIQ AI — nutriq-ai.vercel.app
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NutrIQ_Report_${analysisData.filename.replace(/\.[^/.]+$/, "")}_${Date.now()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-black">

      {/* Background glowing grid lines */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f293708_1px,transparent_1px),linear-gradient(to_bottom,#1f293708_1px,transparent_1px)] bg-[size:4rem_4rem] pointer-events-none opacity-40"></div>

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-900 bg-zinc-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setActiveView("landing")}>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center glow-primary">
              <HeartPulse className="w-5 h-5 text-black stroke-[2.5]" />
            </div>
            <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
              Nutr<span className="text-emerald-400 font-extrabold text-[1.15em] tracking-wide">IQ</span>
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-zinc-400 bg-zinc-900/50 border border-zinc-850 px-1 py-1 rounded-full">
            <button
              onClick={() => setActiveView("landing")}
              className={`px-4 py-1.5 rounded-full transition-all ${
                activeView === "landing"
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/10"
                  : "hover:text-zinc-200 border border-transparent"
              }`}
            >
              Home
            </button>
            <button
              onClick={() => {
                if (!authUser) {
                  setShowAuthModal(true);
                  setAuthMode("login");
                } else {
                  setActiveView("app");
                  setAppTab("scan");
                  setAnalysisData(null);
                  setFile(null);
                }
              }}
              className={`px-4 py-1.5 rounded-full transition-all ${
                activeView === "app"
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/10"
                  : "hover:text-zinc-200 border border-transparent"
              }`}
            >
              Analyzer
            </button>
            <a
              href="#features"
              className="px-4 py-1.5 rounded-full hover:text-zinc-200 transition-all border border-transparent"
            >
              Features
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {/* Audio Toggle Button */}
            <button
              onClick={() => {
                const newVal = !soundEnabled;
                setSoundEnabled(newVal);
                try {
                  localStorage.setItem("nutriq_sound_enabled", String(newVal));
                } catch {}
              }}
              className="h-9 w-9 rounded-full border border-zinc-850 bg-zinc-900/50 hover:border-emerald-500/30 text-zinc-400 hover:text-zinc-50 flex items-center justify-center transition-all active:scale-95 shrink-0"
              title={soundEnabled ? "Mute Sounds" : "Unmute Sounds"}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
            </button>

            {/* Diet Profile Selector */}
            <div className="relative">
              <button
                onClick={() => setShowProfileSelector(!showProfileSelector)}
                className="h-9 px-3 rounded-full border border-zinc-850 bg-zinc-900/50 hover:border-emerald-500/30 text-zinc-300 hover:text-zinc-50 flex items-center gap-1.5 text-xs font-medium transition-all active:scale-95"
              >
                <Settings className="w-3.5 h-3.5 text-zinc-400" />
                <span className="hidden sm:inline capitalize">
                  {dietProfile === "gluten_free" ? "Gluten Free" : dietProfile.replace("_", " ")}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
              </button>
              {showProfileSelector && (
                <div className="absolute right-0 mt-2 w-96 sm:w-[500px] rounded-2xl border border-zinc-850 bg-zinc-950 p-4 shadow-2xl z-50 flex flex-col gap-4 animate-[fadeSlideIn_0.2s_ease_both]">
                  <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                    <span className="text-xs font-bold text-zinc-200">Dietary Profile & Goals</span>
                    <button
                      onClick={() => setShowProfileSelector(false)}
                      className="text-zinc-500 hover:text-zinc-300 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                    {/* Left Column: Profile and Allergens */}
                    <div className="flex flex-col gap-3">
                      <div>
                        <div className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider mb-1.5">Dietary Profile</div>
                        <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-1">
                          {[
                            { id: "general", label: "General Health" },
                            { id: "diabetic", label: "Diabetic Friendly" },
                            { id: "heart", label: "Heart Healthy" },
                            { id: "keto", label: "Keto / Low Carb" },
                            { id: "vegan", label: "Vegan" },
                            { id: "gluten_free", label: "Gluten-Free" },
                          ].map((p) => (
                            <button
                              key={p.id}
                              onClick={() => {
                                handleSaveProfileAndGoals(p.id, calorieLimit, sodiumLimit, sugarLimit);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between ${
                                dietProfile === p.id
                                  ? "bg-emerald-500/10 text-emerald-400"
                                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                              }`}
                            >
                              {p.label}
                              {dietProfile === p.id && <Check className="w-3 h-3 text-emerald-400" />}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="h-px bg-zinc-900"></div>

                      <div>
                        <div className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider mb-1.5">Allergen Filters</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {["wheat", "soy", "milk", "egg", "peanuts", "tree nuts"].map((allergen) => {
                            const checked = customAllergens.includes(allergen);
                            return (
                              <label
                                key={allergen}
                                className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer font-semibold capitalize"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    let updated;
                                    if (checked) {
                                      updated = customAllergens.filter((a) => a !== allergen);
                                    } else {
                                      updated = [...customAllergens, allergen];
                                    }
                                    setCustomAllergens(updated);
                                    localStorage.setItem("nutriq_user_allergens", JSON.stringify(updated));
                                  }}
                                  className="rounded border-zinc-800 bg-zinc-900 text-emerald-500 focus:ring-emerald-500/20 w-3.5 h-3.5"
                                />
                                {allergen}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Goal Limits Input */}
                    <div className="flex flex-col gap-4 border-t sm:border-t-0 sm:border-l border-zinc-900 pt-4 sm:pt-0 sm:pl-4">
                      <div>
                        <div className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider mb-1">Daily Targets</div>
                        <p className="text-[10px] text-zinc-550">Adjust limits (saves on blur)</p>
                      </div>

                      {/* Calorie Limit */}
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold text-zinc-400 flex justify-between">
                          <span>Calories</span>
                          <span className="text-zinc-500">kcal</span>
                        </label>
                        <input
                          type="number"
                          value={calorieLimit}
                          onChange={(e) => setCalorieLimit(Math.max(1, parseInt(e.target.value) || 0))}
                          onBlur={() => handleSaveProfileAndGoals(dietProfile, calorieLimit, sodiumLimit, sugarLimit)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
                        />
                      </div>

                      {/* Sugar Limit */}
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold text-zinc-400 flex justify-between">
                          <span>Sugars</span>
                          <span className="text-zinc-500">grams</span>
                        </label>
                        <input
                          type="number"
                          value={sugarLimit}
                          onChange={(e) => setSugarLimit(Math.max(1, parseInt(e.target.value) || 0))}
                          onBlur={() => handleSaveProfileAndGoals(dietProfile, calorieLimit, sodiumLimit, sugarLimit)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
                        />
                      </div>

                      {/* Sodium Limit */}
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold text-zinc-400 flex justify-between">
                          <span>Sodium</span>
                          <span className="text-zinc-500">mg</span>
                        </label>
                        <input
                          type="number"
                          value={sodiumLimit}
                          onChange={(e) => setSodiumLimit(Math.max(1, parseInt(e.target.value) || 0))}
                          onBlur={() => handleSaveProfileAndGoals(dietProfile, calorieLimit, sodiumLimit, sugarLimit)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500/50"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Local History button */}
            {scanHistory.length > 0 && (
              <button
                onClick={() => { setShowHistory(!showHistory); setActiveView("app"); setAnalysisData(null); }}
                className="relative text-xs sm:text-sm font-medium text-zinc-400 hover:text-emerald-400 transition-colors flex items-center gap-1.5"
              >
                <History className="w-4 h-4" />
                <span className="hidden sm:inline">History</span>
                <span className="absolute -top-1.5 -right-2 w-4 h-4 rounded-full bg-emerald-500 text-black text-[9px] font-bold flex items-center justify-center">
                  {scanHistory.length}
                </span>
              </button>
            )}

            {/* Cloud History (logged-in users) */}
            {authUser && (
              <button
                onClick={() => { fetchCloudHistory(); setShowCloudHistory(true); }}
                className="relative text-xs sm:text-sm font-medium text-zinc-400 hover:text-emerald-400 transition-colors flex items-center gap-1.5"
                title="View your saved cloud scans"
              >
                <Cloud className="w-4 h-4" />
                <span className="hidden sm:inline">My Scans</span>
              </button>
            )}

            <button
              onClick={handleLaunchSample}
              className="text-xs sm:text-sm font-medium text-zinc-400 hover:text-emerald-400 transition-colors hidden sm:block"
            >
              See Demo
            </button>

            {/* Streak Badge */}
            {authUser && scanStreak > 0 && (
              <div className="flex items-center gap-1 px-2.5 h-9 rounded-full border border-orange-500/30 bg-orange-500/5 text-orange-400 text-xs font-bold shadow-md shadow-orange-950/20 animate-pulse shrink-0">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500/30" />
                <span>{scanStreak}d</span>
              </div>
            )}

            {/* Auth: Login/User */}
            {authUser ? (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 h-9 rounded-full border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-xs font-semibold">
                  <User className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline max-w-[80px] truncate">{authUser.username}</span>
                </div>
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="h-9 w-9 rounded-full border border-zinc-800 bg-zinc-900/50 hover:border-red-500/30 hover:text-red-400 text-zinc-400 flex items-center justify-center transition-all active:scale-95"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setShowAuthModal(true); setAuthMode("login"); setAuthError(null); }}
                className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold h-9 px-4 rounded-full border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 hover:bg-emerald-500/15 transition-all active:scale-95"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            )}

            <button
              onClick={() => {
                if (!authUser) {
                  setShowAuthModal(true);
                  setAuthMode("login");
                } else {
                  setActiveView("app");
                  setFile(null);
                  setAnalysisData(null);
                  setShowHistory(false);
                }
              }}
              className="text-xs sm:text-sm font-semibold h-9 px-4 rounded-full bg-emerald-500 text-black hover:bg-emerald-400 transition-all shadow-md shadow-emerald-950/20 active:scale-95"
            >
              Scan Label
            </button>
          </div>
        </div>
      </header>

      {/* LANDING PAGE VIEW */}
      {activeView === "landing" && (
        <main className="flex-1 flex flex-col items-center justify-center">

          {/* Hero Section */}
          <section className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 pt-12 md:pt-20 pb-16 flex flex-col lg:flex-row items-center gap-12 text-left">
            {/* Left Column: Headline, Description, CTAs, Claims */}
            <div className="flex-1 flex flex-col items-start text-left">

              <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-[1.15] bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-transparent">
                Decode what <br /> you eat.
              </h1>

              <p className="mt-6 text-sm sm:text-base text-zinc-405 max-w-xl leading-relaxed">
                Upload any packaged food label. Instantly extract ingredients, normalize nutrients, detect hidden risks, and get actionable coaching guidelines tailored to your active dietary goals.
              </p>

              {/* Claims / Highlights */}
              <div className="mt-8 flex flex-col gap-3">
                {[
                  "OCR Food Label Text Extraction",
                  "Random Forest Risk Classification",
                  "Actionable AI Coaching Insights"
                ].map((claim) => (
                  <div key={claim} className="flex items-center gap-2.5 text-xs text-zinc-400">
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{claim}</span>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
                <button
                  onClick={() => {
                    if (!authUser) {
                      setShowAuthModal(true);
                      setAuthMode("login");
                    } else {
                      setActiveView("app");
                      setAppTab("scan");
                      setFile(null);
                      setAnalysisData(null);
                    }
                  }}
                  className="h-11 px-8 rounded-full bg-emerald-500 text-black font-bold flex items-center justify-center gap-2 hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/10 hover:shadow-emerald-550/20 group active:scale-98 text-xs shrink-0"
                >
                  Start Decoding
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
                <button
                  onClick={handleLaunchSample}
                  className="h-11 px-8 rounded-full border border-zinc-850 hover:border-zinc-700 bg-zinc-900/40 hover:bg-zinc-900 text-zinc-300 font-semibold flex items-center justify-center gap-2 transition-all active:scale-98 text-xs shrink-0"
                >
                  Try Sample Analysis
                </button>
              </div>
            </div>

            {/* Right Column: Simulated Interactive Granola Scan Card */}
            <div className="w-full lg:w-96 shrink-0 relative rounded-2xl border border-zinc-900 bg-zinc-950 p-2 overflow-hidden shadow-2xl shadow-emerald-950/15">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 flex flex-col gap-4 text-left">
                {/* Visual Label Scan */}
                <div className="w-full aspect-[4/3] rounded-lg border border-zinc-800/80 bg-zinc-950/80 p-4 relative flex flex-col justify-between overflow-hidden">
                  <div className="scan-line"></div>
                  <div className="border-b border-zinc-800 pb-2">
                    <div className="text-[10px] uppercase tracking-widest text-zinc-500">Nutrition Facts</div>
                    <div className="text-xs font-bold text-zinc-350 mt-0.5">Organic Wholesome Granola</div>
                  </div>
                  <div className="flex-1 py-3 flex flex-col gap-2 justify-center">
                    <div className="h-3 w-full bg-zinc-900 rounded animate-pulse"></div>
                    <div className="h-3 w-4/5 bg-zinc-900 rounded animate-pulse"></div>
                    <div className="h-3 w-5/6 bg-zinc-900 rounded animate-pulse"></div>
                  </div>
                  <div className="border-t border-zinc-800 pt-2 flex items-center justify-between">
                    <span className="text-[9px] text-zinc-500 font-mono">SCANNING COMPLETED</span>
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                </div>

                {/* Highlights */}
                <div className="flex flex-col gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Low Risk Classification</span>
                    </div>
                    <h3 className="text-lg font-bold mt-1.5">Organic Wholesome Granola</h3>
                    <p className="text-xs text-zinc-400 mt-1">Parsed 9 ingredients. Healthy oils, grains, and seed profile.</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-lg border border-zinc-850 bg-zinc-900/20">
                      <div className="text-[10px] text-zinc-500 uppercase font-semibold">Health Score</div>
                      <div className="text-xl font-extrabold text-emerald-400 mt-0.5">88/100</div>
                    </div>
                    <div className="p-2.5 rounded-lg border border-zinc-850 bg-zinc-900/20">
                      <div className="text-[10px] text-zinc-500 uppercase font-semibold">ML Confidence</div>
                      <div className="text-xl font-extrabold text-emerald-400 mt-0.5">95%</div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 text-[11px] text-emerald-400 bg-emerald-500/5 p-2 rounded border border-emerald-500/10">
                      <CheckCircle className="w-3.5 h-3.5 shrink-0" /> Rich in Fiber (8g per 100g)
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-emerald-400 bg-emerald-500/5 p-2 rounded border border-emerald-500/10">
                      <CheckCircle className="w-3.5 h-3.5 shrink-0" /> Good Protein Source (10g per 100g)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Features Grid */}
          <section id="features" className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-20 border-t border-zinc-900">
            <h2 className="text-3xl font-bold text-center mb-12">Core Technologies</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 md:gap-8">

              <div className="p-6 rounded-xl border border-zinc-900 bg-zinc-900/20 hover:border-zinc-800 hover:bg-zinc-900/40 transition-all">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center mb-4">
                  <Activity className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold mb-2">Automated OCR</h3>
                <p className="text-sm text-zinc-400">EasyOCR reads packaging values and estimates processing quality to prevent inaccurate readouts.</p>
              </div>

              <div className="p-6 rounded-xl border border-zinc-900 bg-zinc-900/20 hover:border-zinc-800 hover:bg-zinc-900/40 transition-all">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center mb-4">
                  <Sparkles className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold mb-2">Random Forest Risk Classification</h3>
                <p className="text-sm text-zinc-400">Trained on 100,000 Open Food Facts profiles to dynamically map food item risks (Low/Moderate/High).</p>
              </div>

              <div className="p-6 rounded-xl border border-zinc-900 bg-zinc-900/20 hover:border-zinc-800 hover:bg-zinc-900/40 transition-all sm:col-span-2 md:col-span-1">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center mb-4">
                  <MessageSquare className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold mb-2">Interactive AI Coach</h3>
                <p className="text-sm text-zinc-400">Chat with the coach to clarify ingredient implications, diabetic safety, or diet options in real-time.</p>
              </div>

            </div>
          </section>

          {/* Daily nutrition log widget on landing page if they have logged anything */}
          {loggedServings.length > 0 && (
            <section className="w-full max-w-lg mx-auto px-4 sm:px-6 mb-12">
              {renderDailyNutritionLog()}
            </section>
          )}

          {/* Interactive Ingredient Glossary Section */}
          <section className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-12 border-t border-zinc-900">
            <div className="text-center mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold">Ingredient Safety Glossary</h2>
              <p className="text-xs sm:text-sm text-zinc-400 mt-2 font-medium">
                Search food ingredients instantly to look up safety levels, potential risk assessments, and healthy alternatives.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-5 sm:p-6 flex flex-col gap-4 shadow-xl">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={glossaryQuery}
                  onChange={(e) => handleGlossarySearch(e.target.value)}
                  placeholder="Type an ingredient (e.g., maltodextrin, MSG, palm oil)..."
                  className="flex-1 bg-zinc-950 text-xs sm:text-sm text-zinc-100 rounded-full px-5 h-11 border border-zinc-800 focus:outline-none focus:border-emerald-500"
                />
                {glossaryQuery && (
                  <button
                    onClick={() => { setGlossaryQuery(""); setGlossaryResult(null); }}
                    className="h-11 w-11 rounded-full border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200 flex items-center justify-center transition-all"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Suggestions */}
              {(!glossaryQuery || glossaryQuery.length < 2) && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-[10px] text-zinc-500 uppercase font-semibold">Try searching:</span>
                  {["maltodextrin", "msg", "palm oil", "carrageenan", "aspartame"].map((word) => (
                    <button
                      key={word}
                      onClick={() => handleGlossarySearch(word)}
                      className="px-2.5 py-1 rounded-full bg-zinc-950 border border-zinc-850 hover:border-zinc-700 text-[10px] text-zinc-400 hover:text-zinc-200 font-semibold capitalize transition-all"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              )}

              {/* Glossary Results Display Card */}
              {glossaryResult && (
                <div className="mt-2 p-5 rounded-xl border border-zinc-850 bg-zinc-950/40 flex flex-col gap-4 animate-fade-in">
                  {glossaryResult.notFound ? (
                    <div className="flex items-start gap-3 text-zinc-400">
                      <HelpCircle className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-zinc-300">Ingredient not found in local database</p>
                        <p className="text-[11px] text-zinc-500 mt-1">
                          We couldn't locate "{glossaryResult.name}" in our curated safety glossary. Try searching for standard additives like <strong className="text-zinc-400">MSG</strong>, <strong className="text-zinc-400">maltodextrin</strong>, or preservatives.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="flex justify-between items-center flex-wrap gap-2">
                        <span className="font-extrabold text-base text-zinc-100 capitalize">{glossaryResult.name}</span>
                        <span className={`inline-flex items-center gap-1 px-3 py-0.5 rounded text-xs font-bold border ${getRiskColor(glossaryResult.risk)}`}>
                          {getRiskIcon(glossaryResult.risk)}
                          {glossaryResult.risk} Risk
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4 text-xs text-zinc-400 mt-1">
                        <div>
                          <span className="text-[10px] uppercase text-zinc-600 block">Category</span>
                          <span className="font-semibold text-zinc-300">{glossaryResult.category}</span>
                        </div>
                      </div>

                      <div className="text-xs text-zinc-350 leading-relaxed border-t border-zinc-900/60 pt-3">
                        {glossaryResult.explanation}
                      </div>

                      {glossaryResult.swaps && glossaryResult.swaps.length > 0 && (
                        <div className="mt-2 border-t border-zinc-900/60 pt-3">
                          <span className="text-[10px] uppercase text-zinc-500 font-extrabold block mb-2">Recommended Swaps</span>
                          <p className="text-[11px] text-zinc-400 italic mb-2">{glossaryResult.swapReason}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {glossaryResult.swaps.map((swap: string) => (
                              <span key={swap} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
                                <CheckCircle className="w-3.5 h-3.5" />
                                {swap}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </main>
      )}

      {/* DASHBOARD SCANNER VIEW */}
      {activeView === "app" && (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">

          {/* Header Actions */}
          <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Food Intelligence Scanner</h1>
              <p className="text-sm text-zinc-400">Scan nutrition labels to extract detailed intelligence reports.</p>
            </div>
            {appTab === "scan" && analysisData && (
              <div className="flex items-center gap-2 flex-wrap">
                {/* Log Serving Button */}
                <button
                  onClick={handleLogServing}
                  className="h-9 px-4 rounded-full bg-emerald-500 text-black hover:bg-emerald-400 font-extrabold flex items-center gap-1.5 text-xs transition-all active:scale-95 shrink-0 shadow-lg shadow-emerald-550/15"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Serving
                </button>
                {/* Find Alternatives Button */}
                <button
                  onClick={() => setShowAlternatives(!showAlternatives)}
                  className={`h-9 px-4 rounded-full border flex items-center gap-2 text-xs font-semibold transition-all active:scale-95 shrink-0 ${
                    showAlternatives
                      ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400"
                      : "border-zinc-800 bg-zinc-900 hover:border-emerald-500/30 hover:text-emerald-400 text-zinc-300"
                  }`}
                >
                  <Leaf className="w-3.5 h-3.5" />
                  Find Alternatives
                </button>
                {/* Download Report Button */}
                <button
                  onClick={generateReport}
                  className="h-9 px-4 rounded-full border border-zinc-800 bg-zinc-900 hover:border-emerald-500/30 hover:text-emerald-400 text-zinc-300 flex items-center gap-2 text-xs font-semibold transition-all active:scale-95 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Report
                </button>
                {/* Compare Button */}
                {scanHistory.length > 1 && (
                  <button
                    onClick={() => {
                      setCompareTarget(null);
                      setShowCompareModal(true);
                    }}
                    className="h-9 px-4 rounded-full border border-zinc-800 bg-zinc-900 hover:border-emerald-500/30 hover:text-emerald-400 text-zinc-300 flex items-center gap-2 text-xs font-semibold transition-all active:scale-95 shrink-0"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Compare
                  </button>
                )}
                {/* Scan Another */}
                <button
                  onClick={() => {
                    setAnalysisData(null);
                    setFile(null);
                    setFilePreview(null);
                    setShowHistory(false);
                    setShowAlternatives(false);
                  }}
                  className="h-9 px-4 rounded-full border border-zinc-800 bg-zinc-900 hover:bg-zinc-850 hover:text-zinc-50 flex items-center gap-2 text-xs font-semibold transition-all active:scale-95 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Scan Another
                </button>
              </div>
            )}
          </div>

          {/* Tab Navigation */}
          <div className="flex border-b border-zinc-900 gap-6 text-sm font-medium">
            <button
              onClick={() => setAppTab("scan")}
              className={`pb-3 border-b-2 transition-all ${
                appTab === "scan"
                  ? "border-emerald-500 text-emerald-400 font-bold"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Scan & Analyze
            </button>
            <button
              onClick={() => {
                if (!authUser) {
                  setShowAuthModal(true);
                  setAuthMode("login");
                } else {
                  setAppTab("intake");
                }
              }}
              className={`pb-3 border-b-2 transition-all ${
                appTab === "intake"
                  ? "border-emerald-500 text-emerald-400 font-bold"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Daily Intake Log
            </button>
            <button
              onClick={() => {
                if (!authUser) {
                  setShowAuthModal(true);
                  setAuthMode("login");
                } else {
                  setAppTab("glossary");
                }
              }}
              className={`pb-3 border-b-2 transition-all ${
                appTab === "glossary"
                  ? "border-emerald-500 text-emerald-400 font-bold"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Ingredient Glossary
            </button>
          </div>

          {appTab === "scan" && (
            <>

          {/* SCAN HISTORY PANEL */}
          {showHistory && !analysisData && scanHistory.length > 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/20 p-5 flex flex-col gap-4 fade-slide-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-emerald-400" />
                  <h2 className="font-bold text-sm">Recent Scans</h2>
                  <span className="text-[10px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded font-semibold">{scanHistory.length}</span>
                </div>
                <button
                  onClick={clearHistory}
                  className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear All
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {scanHistory.map((entry, idx) => (
                  <button
                    key={entry.id}
                    onClick={() => loadFromHistory(entry)}
                    className="text-left p-4 rounded-xl border border-zinc-800 bg-zinc-950/40 hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all active:scale-98 flex gap-3 group fade-slide-in"
                    style={{ animationDelay: `${idx * 50}ms` }}
                  >
                    {/* Thumbnail */}
                    <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                      {entry.previewUrl ? (
                        <img src={entry.previewUrl} alt={entry.filename} className="w-full h-full object-cover" />
                      ) : (
                        <HeartPulse className="w-5 h-5 text-zinc-700" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-zinc-200 truncate group-hover:text-emerald-300 transition-colors">
                        {entry.filename}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${getRiskBadgeColor(entry.riskLabel)}`}>
                          {entry.riskLabel}
                        </span>
                        <span className="text-[10px] text-zinc-500">{formatHistoryTime(entry.scannedAt)}</span>
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-1">Score: {entry.healthScore}/100</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* UPLOAD PANEL & SCANNING LOADING LAYOUT */}
          {!analysisData && (
            <div className="flex-1 flex flex-col md:flex-row gap-6 min-h-[400px]">

              {/* Left Main Area: Upload & Barcode */}
              <div className="flex-1 flex flex-col gap-6">
                {/* Image Upload Zone */}
                <div
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  className="w-full rounded-2xl border-2 border-dashed border-zinc-850 hover:border-emerald-500/40 bg-zinc-900/10 hover:bg-emerald-500/[0.01] transition-all flex flex-col items-center justify-center p-8 text-center relative overflow-hidden group min-h-[300px]"
                >
                  {filePreview ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/90 z-20">
                      {loading ? (
                        <div className="w-full max-w-xs flex flex-col items-center gap-4">
                          <div className="relative w-full aspect-[4/3] rounded-lg border border-zinc-850 bg-zinc-900 overflow-hidden flex items-center justify-center p-2 shadow-2xl">
                            <div className="scan-line"></div>
                            <span className="text-[10px] text-zinc-500 font-mono tracking-widest uppercase">SCANNING LABEL...</span>
                          </div>
                          <div className="w-full bg-zinc-900 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-emerald-500 h-full rounded-full transition-all duration-300 shadow-md shadow-emerald-550/30"
                              style={{ width: `${scanProgress}%` }}
                            ></div>
                          </div>
                          <div className="text-xs text-zinc-400 font-semibold flex items-center gap-2">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                            <span>Extracted nutritional parameters... {scanProgress}%</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-4">
                          <div className="w-44 h-44 border border-zinc-800 bg-zinc-900 rounded-xl overflow-hidden">
                            <img src={filePreview} alt="Selected label" className="w-full h-full object-cover" />
                          </div>
                          <div className="flex gap-3">
                            <button
                              onClick={() => runAnalysis(false)}
                              className="h-10 px-6 rounded-full bg-emerald-500 text-black font-bold text-sm hover:bg-emerald-400 transition-all shadow-md"
                            >
                              Analyze Selected Image
                            </button>
                            <button
                              onClick={() => { setFile(null); setFilePreview(null); }}
                              className="h-10 px-4 rounded-full border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 transition-all"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="flex flex-col items-center gap-4 group-hover:scale-[1.02] transition-transform duration-300">
                    <div className="w-14 h-14 rounded-full bg-zinc-900/60 border border-zinc-800 flex items-center justify-center shadow-lg group-hover:border-emerald-500/20 group-hover:bg-emerald-500/5 transition-all">
                      <Upload className="w-6 h-6 text-zinc-400 group-hover:text-emerald-400" />
                    </div>
                    <div>
                      <p className="font-semibold text-zinc-200">Drag & drop label image</p>
                      <p className="text-xs text-zinc-500 mt-1">Supports PNG, JPG, or JPEG files</p>
                    </div>
                    <label className="h-9 px-4 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex items-center cursor-pointer transition-all active:scale-95 mt-2">
                      Browse Files
                      <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                    </label>
                  </div>
                </div>

                {/* Barcode Lookup Card */}
                <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-6 flex flex-col gap-4 text-left shadow-xl hover:border-zinc-800 transition-all">
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-5 h-5 text-emerald-400" />
                    <div>
                      <h3 className="font-bold text-sm text-zinc-200">Lookup Product by Barcode</h3>
                      <p className="text-xs text-zinc-500 mt-0.5">Directly query the Open Food Facts database using barcode numbers.</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={barcodeInput}
                        onChange={(e) => setBarcodeInput(e.target.value)}
                        placeholder="e.g. 5449000000996 (Coca-Cola) or 3017620422003 (Nutella)"
                        onKeyDown={(e) => e.key === "Enter" && handleBarcodeLookup()}
                        className="w-full bg-zinc-950 text-xs sm:text-sm text-zinc-100 rounded-full px-5 h-11 border border-zinc-800 focus:outline-none focus:border-emerald-500 transition"
                      />
                    </div>
                    <button
                      onClick={() => handleBarcodeLookup()}
                      disabled={barcodeLoading}
                      className="h-11 px-6 rounded-full bg-emerald-500 text-black font-bold text-xs hover:bg-emerald-400 transition-all active:scale-95 disabled:opacity-50 shrink-0 flex items-center justify-center gap-1.5"
                    >
                      {barcodeLoading ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        "Lookup Code"
                      )}
                    </button>
                  </div>
                  {/* Quick Barcode shortcuts for testing */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-zinc-500 font-semibold uppercase">Quick shortcuts:</span>
                    {[
                      { code: "5449000000996", label: "Coca-Cola" },
                      { code: "3017620422003", label: "Nutella" },
                      { code: "7622300482813", label: "Oreo" }
                    ].map((shortcut) => (
                      <button
                        key={shortcut.code}
                        onClick={() => {
                          setBarcodeInput(shortcut.code);
                          handleBarcodeLookup(shortcut.code);
                        }}
                        className="px-2.5 py-1 rounded-full bg-zinc-950 border border-zinc-850 hover:border-zinc-700 text-[10px] text-zinc-400 hover:text-emerald-400 font-semibold transition-all"
                      >
                        {shortcut.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Side instructions and sample button */}
              <div className="w-full md:w-72 lg:w-80 flex flex-col gap-4">
                <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-5 sm:p-6 flex flex-col justify-between h-full">
                  <div>
                    <h3 className="font-bold text-lg mb-2">Instructions</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed mb-4">
                      For best results, upload a clear, well-lit photo containing both the Nutrition Facts table and the Ingredients list.
                    </p>
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start gap-2.5 text-xs">
                        <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span>Ensure the text is fully legible.</span>
                      </div>
                      <div className="flex items-start gap-2.5 text-xs">
                        <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span>Avoid high angles, gloss, or shadows.</span>
                      </div>
                      <div className="flex items-start gap-2.5 text-xs">
                        <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span>Include the complete ingredients section.</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-zinc-850 pt-4 mt-6 flex flex-col gap-2">
                    <p className="text-xs text-zinc-500 mb-1">No packaging image handy? Try our prepared dataset scan.</p>
                    <button
                      onClick={handleLaunchSample}
                      className="w-full h-10 px-4 rounded-full bg-gradient-to-r from-emerald-500/10 to-teal-600/10 border border-emerald-500/25 hover:border-emerald-500/50 text-emerald-400 hover:text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-98"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Try Sample Label Analysis
                    </button>

                    {/* History shortcut inside instructions panel */}
                    {scanHistory.length > 0 && (
                      <button
                        onClick={() => setShowHistory(!showHistory)}
                        className="w-full h-10 px-4 rounded-full border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 transition-all"
                      >
                        <History className="w-3.5 h-3.5" />
                        View Recent Scans ({scanHistory.length})
                      </button>
                    )}
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* DYNAMIC ANALYSIS REPORT DASHBOARD */}
          {analysisData && (
            <div className="flex-1 flex flex-col lg:flex-row gap-6 items-stretch">

              {/* LEFT COLUMN: Scan summary, Health Score, Alerts */}
              <div className="w-full lg:w-88 xl:w-96 flex flex-col gap-5 shrink-0">

                {/* Scanned Image Preview Panel */}
                <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-4 relative flex flex-col justify-between overflow-hidden">
                  <div className="flex items-center justify-between mb-3 border-b border-zinc-850 pb-2">
                    <span className="text-xs font-mono text-zinc-500 uppercase">Document Scan Details</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 font-medium">
                      {analysisData.ocr_confidence?.warning ? "⚠ Low OCR Confidence" : "OCR confidence acceptable"}
                    </span>
                  </div>
                  {/* Actual image preview or placeholder */}
                  <div className="aspect-[4/3] rounded-lg bg-zinc-950 border border-zinc-900 flex items-center justify-center overflow-hidden select-none">
                    {filePreview ? (
                      <img
                        src={filePreview}
                        alt={analysisData.filename}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-zinc-700">
                        <HeartPulse className="w-12 h-12" />
                        <span className="text-[10px] font-mono uppercase tracking-wider">Demo Scan</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-3">
                    <div className="text-xs text-zinc-500">FILENAME</div>
                    <div className="text-sm font-semibold truncate text-zinc-300">{analysisData.filename}</div>
                  </div>
                </div>

                {/* Health Score Circular Panel */}
                {(() => {
                  const score = calculateHealthScore(analysisData);
                  const strokeDashoffset = 282.6 - (282.6 * score) / 100;
                  const prediction = analysisData.ml_prediction?.risk_label || "Moderate Risk";
                  const confidence = analysisData.ml_prediction?.confidence || 0.8;

                  return (
                    <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-6 flex flex-col items-center text-center">
                      <h3 className="font-bold text-zinc-400 text-sm uppercase tracking-wide">Food Safety Assessment</h3>

                      <div className="relative w-36 h-36 mt-6 flex items-center justify-center">
                        <svg className="w-full h-full transform -rotate-90">
                          <circle
                            cx="72"
                            cy="72"
                            r="45"
                            className="stroke-zinc-800"
                            strokeWidth="8"
                            fill="transparent"
                          />
                          <circle
                            cx="72"
                            cy="72"
                            r="45"
                            className={`transition-all duration-1000 ${getScoreColor(score)}`}
                            strokeWidth="8"
                            fill="transparent"
                            strokeDasharray="282.6"
                            strokeDashoffset={strokeDashoffset}
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute flex flex-col items-center justify-center">
                          <span className="text-3xl font-extrabold tracking-tight">{score}</span>
                          <span className="text-[10px] text-zinc-500 font-semibold uppercase">Score</span>
                        </div>
                      </div>

                      <div className="mt-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getRiskColor(prediction)}`}>
                          {getRiskIcon(prediction)}
                          {prediction}
                        </span>
                        <p className="text-xs text-zinc-500 mt-2">
                          ML Classifier confidence: <strong>{intConfidence(confidence)}%</strong>
                        </p>
                      </div>

                      {/* ML Probability Breakdown */}
                      {analysisData.ml_prediction?.probabilities && (
                        <div className="w-full mt-4 pt-4 border-t border-zinc-900/60">
                          <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2 text-left">Model Probability</div>
                          {Object.entries(analysisData.ml_prediction.probabilities).map(([label, prob]: [string, any]) => (
                            <div key={label} className="flex items-center gap-2 text-[11px] mb-1.5">
                              <span className="text-zinc-400 w-28 text-left truncate">{label}</span>
                              <div className="flex-1 bg-zinc-900 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${label.includes("High") ? "bg-rose-500" : label.includes("Moderate") ? "bg-amber-500" : "bg-emerald-500"}`}
                                  style={{ width: `${Math.round(prob * 100)}%` }}
                                />
                              </div>
                              <span className="text-zinc-400 w-8 text-right">{Math.round(prob * 100)}%</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Allergen & Additive Warning Panel */}
                {analysisData.allergens && analysisData.allergens.length > 0 && (
                  <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-5 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                      <ShieldAlert className="w-5 h-5" />
                      <span>Allergen Warning Detected</span>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {analysisData.allergens.map((allergen: string) => (
                        <span key={allergen} className="px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-semibold capitalize">
                          {allergen}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] text-rose-400/80 leading-relaxed mt-1">
                      Individuals with sensitivities should avoid consumption. Check packaging details for possible trace contamination.
                    </p>
                  </div>
                )}
                {/* Dietary Profile Warning Panel */}
                {dietProfile !== "general" && getProfileWarnings().length > 0 && (
                  <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5 flex flex-col gap-3 fade-slide-in">
                    <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                      <AlertTriangle className="w-5 h-5" />
                      <span className="capitalize">{dietProfile === "gluten_free" ? "Gluten Free" : dietProfile.replace("_", " ")} Alert</span>
                    </div>
                    <ul className="flex flex-col gap-1.5 pl-5 list-disc text-xs text-amber-300/90 leading-relaxed">
                      {getProfileWarnings().map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {dietProfile !== "general" && getProfileWarnings().length === 0 && (
                  <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 flex items-center gap-3 fade-slide-in">
                    <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-emerald-400 capitalize">{dietProfile === "gluten_free" ? "Gluten Free" : dietProfile.replace("_", " ")} Approved</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5">This product appears fully compatible with your active dietary profile.</p>
                    </div>
                  </div>
                )}

                {/* Custom Allergen Alert Banner */}
                {(() => {
                  const productAllergens = (analysisData.allergens || []).map((a: string) => a.toLowerCase());
                  const matchedCustom = customAllergens.filter((a) =>
                    productAllergens.includes(a.toLowerCase())
                  );
                  if (matchedCustom.length === 0) return null;
                  return (
                    <div className="rounded-2xl border border-rose-600 bg-rose-950/40 p-5 flex flex-col gap-3 animate-pulse">
                      <div className="flex items-center gap-2 text-rose-400 font-extrabold text-sm">
                        <AlertTriangle className="w-5 h-5 text-rose-500" />
                        <span>⚠️ Custom Allergen Alert</span>
                      </div>
                      <p className="text-xs text-rose-200">
                        This product contains ingredients you are allergic to:{" "}
                        <strong className="capitalize text-white">{matchedCustom.join(", ")}</strong>!
                      </p>
                    </div>
                  );
                })()}

              </div>

              {/* CENTRAL/RIGHT COLUMN: Nutrition Table, Ingredients, Decision Coach */}
              <div className="flex-1 flex flex-col gap-6 min-w-0">

                {/* Nutrition Distribution with % Daily Value */}
                <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-5 sm:p-6 flex flex-col gap-5">
                  <div className="border-b border-zinc-850 pb-4 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="w-5 h-5 text-emerald-400" />
                      <h2 className="text-base sm:text-lg font-bold">Nutritional Distribution (per 100g)</h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-zinc-600 font-mono bg-zinc-900/60 px-2 py-0.5 rounded">
                        % DV = % Daily Value (2000 kcal)
                      </span>
                      <span className="text-xs text-zinc-500 font-mono">
                        Serving: {analysisData.serving_info?.serving_size || 100}{analysisData.serving_info?.unit || "g"}
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const nutrition = analysisData.normalized_nutrition || {};
                    const items = [
                      { key: "calories",    label: "Energy",         color: "bg-amber-500",   dangerColor: "bg-amber-600" },
                      { key: "total_carbs", label: "Carbohydrates",  color: "bg-emerald-500", dangerColor: "bg-emerald-600" },
                      { key: "total_fat",   label: "Total Fats",     color: "bg-blue-500",    dangerColor: "bg-blue-600" },
                      { key: "protein",     label: "Proteins",       color: "bg-teal-400",    dangerColor: "bg-teal-500" },
                      { key: "sugar",       label: "Sugars",         color: "bg-rose-500",    dangerColor: "bg-rose-600" },
                      { key: "sodium",      label: "Sodium",         color: "bg-orange-500",  dangerColor: "bg-orange-600" },
                      { key: "fiber",       label: "Dietary Fiber",  color: "bg-indigo-400",  dangerColor: "bg-indigo-500" },
                    ];

                    return (
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                        {/* Animated Bars */}
                        <div className="flex flex-col gap-4">
                          {items.map((item, idx) => {
                            const dv = DAILY_VALUES[item.key];
                            const val = nutrition[item.key] || 0;
                            const pct = Math.min(100, (val / dv.dv) * 100);
                            const dvPct = Math.round((val / dv.dv) * 100);
                            const isDanger = dvPct > 80;

                            return (
                              <div key={item.key} className="flex flex-col gap-1.5">
                                <div className="flex justify-between items-center text-xs font-semibold">
                                  <span className="text-zinc-400">{item.label}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-zinc-200">{val} {dv.unit}</span>
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                      isDanger
                                        ? "bg-rose-500/15 text-rose-400"
                                        : dvPct > 50
                                        ? "bg-amber-500/15 text-amber-400"
                                        : "bg-zinc-800 text-zinc-500"
                                    }`}>
                                      {dvPct}% DV
                                    </span>
                                  </div>
                                </div>
                                <div className="w-full bg-zinc-900/60 h-2.5 rounded-full overflow-hidden border border-zinc-800/40">
                                  <div
                                    className={`${isDanger ? item.dangerColor : item.color} h-full rounded-full bar-animate bar-delay-${idx}`}
                                    style={{ width: `${pct}%` }}
                                  ></div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Risk Flags Summary */}
                        <div className="flex flex-col gap-3">
                          <h4 className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">Risk Flags</h4>
                          <div className="flex flex-col gap-2">
                            {[
                              { label: "Sodium Threshold (>600mg)", flag: analysisData.ml_features?.high_sodium_flag, danger: "EXCEEDED", safe: "SAFE" },
                              { label: "Sugars Threshold (>15g)", flag: analysisData.ml_features?.high_sugar_flag, danger: "EXCEEDED", safe: "SAFE" },
                              { label: "Calorie density (>300 kcal)", flag: analysisData.ml_features?.high_calorie_flag, danger: "HIGH DENSITY", safe: "MODERATE" },
                              { label: "Preservatives", flag: analysisData.ml_features?.has_preservative, danger: "PRESENT", safe: "NONE" },
                              { label: "Refined Oils", flag: analysisData.ml_features?.has_refined_oil, danger: "PRESENT", safe: "NONE" },
                              { label: "Processed Carbs", flag: analysisData.ml_features?.has_processed_carbs, danger: "PRESENT", safe: "NONE" },
                            ].map((f) => (
                              <div key={f.label} className="flex items-center justify-between text-xs p-2 rounded bg-zinc-900/40 border border-zinc-850">
                                <span className="text-zinc-400">{f.label}</span>
                                <span className={`font-bold ${f.flag ? "text-rose-400" : "text-emerald-400"}`}>
                                  {f.flag ? f.danger : f.safe}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* INGREDIENT INTELLIGENCE CARDS */}
                <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-5 sm:p-6 flex flex-col gap-4">
                  <div className="border-b border-zinc-850 pb-3 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-400" />
                    <h2 className="text-base sm:text-lg font-bold">Ingredient Intelligence</h2>
                  </div>

                  <p className="text-xs text-zinc-400">
                    Parsed <strong className="text-zinc-200">{analysisData.ingredients?.length || 0}</strong> ingredients. Click any chip to view safety analysis:
                  </p>

                  {/* Grouped Chips */}
                  {(() => {
                    const groups = groupIngredients(analysisData.ingredient_insights || []);
                    const sections = [
                      { id: "whole", label: "Base & Whole Foods", list: groups.whole, border: "border-zinc-800/40 bg-zinc-900/10 text-zinc-300" },
                      { id: "fats", label: "Added Fats & Oils", list: groups.fats, border: "border-blue-500/15 bg-blue-500/5 text-blue-300" },
                      { id: "sweeteners", label: "Sweeteners & Processed Carbs", list: groups.sweeteners, border: "border-rose-500/15 bg-rose-500/5 text-rose-300" },
                      { id: "additives", label: "Additives & Preservatives", list: groups.additives, border: "border-amber-500/15 bg-amber-500/5 text-amber-300" },
                    ];

                    return (
                      <div className="flex flex-col gap-3">
                        {sections.map((sec) => {
                          if (sec.list.length === 0) return null;
                          return (
                            <div key={sec.id} className={`p-3 rounded-xl border ${sec.border} flex flex-col gap-2`}>
                              <span className="text-[9px] font-extrabold uppercase tracking-wider block opacity-70">{sec.label}</span>
                              <div className="flex flex-wrap gap-1.5">
                                {sec.list.map((insight: any) => (
                                  <button
                                    key={insight.ingredient}
                                    onClick={() => setSelectedIngredient(insight)}
                                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all active:scale-95 flex items-center gap-1.5 ${
                                      selectedIngredient?.ingredient === insight.ingredient
                                        ? "bg-emerald-500 text-black border-emerald-400 shadow-sm shadow-emerald-500/20"
                                        : "bg-zinc-950/60 text-zinc-300 border-zinc-800 hover:border-zinc-700"
                                    }`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${
                                      insight.risk.toLowerCase().includes("low") ? "bg-emerald-400" :
                                      insight.risk.toLowerCase().includes("moderate") ? "bg-amber-400" : "bg-rose-400"
                                    }`}></span>
                                    {insight.ingredient}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Selected Ingredient Details */}
                  {selectedIngredient && (
                    <div className="mt-2 p-4 rounded-xl border border-zinc-850 bg-zinc-950/40 transition-all flex flex-col gap-2 fade-slide-in">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-bold text-sm text-zinc-100">{selectedIngredient.ingredient}</span>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold border ${getRiskColor(selectedIngredient.risk)}`}>
                          {getRiskIcon(selectedIngredient.risk)}
                          {selectedIngredient.risk} Risk
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-xs text-zinc-400 mt-1">
                        <div>
                          <span className="text-[10px] uppercase text-zinc-600 block">Category</span>
                          <span className="font-medium text-zinc-300">{selectedIngredient.category}</span>
                        </div>
                      </div>
                      <div className="mt-2 text-xs text-zinc-400 border-t border-zinc-900/60 pt-2 leading-relaxed">
                        {selectedIngredient.explanation}
                      </div>
                    </div>
                  )}
                </div>

                {/* HEALTHY ALTERNATIVES PANEL */}
                {showAlternatives && (() => {
                  const alternatives = getIngredientAlternatives();
                  const coachSwaps = analysisData.decision_coaching?.healthier_swaps || [];
                  const riskLabel = analysisData.ml_prediction?.risk_label || "";
                  const isHighRisk = riskLabel.includes("High") || riskLabel.includes("Moderate");
                  return (
                    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 sm:p-6 flex flex-col gap-5 fade-slide-in">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Leaf className="w-5 h-5 text-emerald-400" />
                          <h2 className="text-base sm:text-lg font-bold text-emerald-400">Healthier Alternatives</h2>
                        </div>
                        <button onClick={() => setShowAlternatives(false)} className="text-zinc-500 hover:text-zinc-200 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Product-level swaps from coaching */}
                      {coachSwaps.length > 0 && (
                        <div className="flex flex-col gap-2">
                          <h3 className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">🔄 Product-Level Swaps</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {coachSwaps.map((swap: string, idx: number) => (
                              <div key={idx} className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-950/40 border border-emerald-500/10">
                                <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                                <span className="text-xs text-zinc-300">{swap}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Ingredient-level alternatives */}
                      {alternatives.length > 0 ? (
                        <div className="flex flex-col gap-4">
                          <h3 className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">🧪 Ingredient-Level Alternatives</h3>
                          {alternatives.map((alt) => (
                            <div key={alt.ingredient} className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/40 flex flex-col gap-2">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="font-semibold text-sm text-zinc-100">{alt.ingredient}</span>
                                <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${getRiskColor(alt.risk)}`}>
                                  {alt.risk} Risk
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-500 italic">{alt.reason}</p>
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {alt.swaps.map((swap) => (
                                  <span key={swap} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-semibold">
                                    <CheckCircle className="w-3 h-3" />
                                    {swap}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 p-4 rounded-xl bg-zinc-950/40 border border-zinc-800">
                          <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                          <div>
                            <p className="text-sm font-semibold text-zinc-200">No concerning flagged ingredients found</p>
                            <p className="text-xs text-zinc-500 mt-0.5">The detected ingredients don't have commonly known problematic substitutes. Consider the overall product alternatives above.</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* DECISION COACHING PANEL */}
                {analysisData.decision_coaching && (
                  <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 overflow-hidden flex flex-col">

                    {/* Header Summary */}
                    <div className="p-5 sm:p-6 bg-gradient-to-r from-emerald-950/20 to-teal-950/20 border-b border-zinc-900">
                      <div className="flex items-center gap-2 mb-2">
                        <Sparkles className="w-5 h-5 text-emerald-400" />
                        <h3 className="font-bold text-base sm:text-lg text-emerald-400">NutriQ Coach Recommendation</h3>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed font-medium">
                        "{analysisData.decision_coaching.risk_summary}"
                      </p>
                    </div>

                    {/* Tab Navigation */}
                    <div className="flex overflow-x-auto border-b border-zinc-900 bg-zinc-950/20 px-2 py-1.5 scrollbar-none gap-1">
                      {[
                        { id: "actions",  label: "Smart Actions", icon: <CheckCircle className="w-3.5 h-3.5" /> },
                        { id: "swaps",    label: "Healthier Swaps", icon: <ArrowRightLeft className="w-3.5 h-3.5" /> },
                        { id: "pairings", label: "Pairing Tips", icon: <Activity className="w-3.5 h-3.5" /> },
                        { id: "portions", label: "Portions", icon: <Flame className="w-3.5 h-3.5" /> },
                        { id: "timing",   label: "Timing", icon: <Clock className="w-3.5 h-3.5" /> },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          onClick={() => setActiveCoachTab(tab.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                            activeCoachTab === tab.id
                              ? "bg-zinc-900 text-emerald-400"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                        >
                          {tab.icon}
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {/* Tab Content */}
                    <div className="p-5 sm:p-6">
                      <ul className="flex flex-col gap-3">
                        {(() => {
                          const coach = analysisData.decision_coaching;
                          let items: string[] = [];

                          if (activeCoachTab === "actions")  items = coach.smart_actions || [];
                          else if (activeCoachTab === "swaps")    items = coach.healthier_swaps || [];
                          else if (activeCoachTab === "pairings") items = coach.pairing_suggestions || [];
                          else if (activeCoachTab === "portions") items = coach.portion_guidance || [];
                          else if (activeCoachTab === "timing")   items = coach.timing_guidance || [];

                          if (items.length === 0) {
                            return <li className="text-xs text-zinc-500 italic">No specific guidance for this category.</li>;
                          }

                          return items.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-3 text-xs leading-relaxed text-zinc-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0"></span>
                              <span>{item}</span>
                            </li>
                          ));
                        })()}
                      </ul>

                      {/* Disclaimer footer */}
                      <div className="border-t border-zinc-900/60 pt-4 mt-6 flex items-start gap-2 text-[10px] text-zinc-500 leading-normal">
                        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>{analysisData.decision_coaching.disclaimer}</span>
                      </div>
                    </div>

                  </div>
                )}

              </div>

            </div>
          )}

          </>
          )}

          {appTab === "intake" && (
            <div className="max-w-2xl mx-auto w-full fade-slide-in">
              <div className="text-center mb-6">
                <h2 className="text-xl font-bold">Your Daily Intake & Nutrition Tracker</h2>
                <p className="text-xs text-zinc-450 mt-1 font-medium">Keep track of your calories, sugar, and sodium budget across all meals.</p>
              </div>
              {renderDailyNutritionLog()}
            </div>
          )}

          {appTab === "glossary" && (
            <div className="max-w-3xl mx-auto w-full fade-slide-in">
              <div className="text-center mb-6">
                <h2 className="text-xl font-bold">Ingredient Safety Glossary</h2>
                <p className="text-xs text-zinc-450 mt-1 font-medium">Search food additives, sweeteners, and preservatives to evaluate safety risks.</p>
              </div>
              <div className="rounded-2xl border border-zinc-900 bg-zinc-900/20 p-5 sm:p-6 flex flex-col gap-4 shadow-xl">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={glossaryQuery}
                    onChange={(e) => handleGlossarySearch(e.target.value)}
                    placeholder="Type an ingredient (e.g., maltodextrin, MSG, palm oil)..."
                    className="flex-1 bg-zinc-950 text-xs sm:text-sm text-zinc-100 rounded-full px-5 h-11 border border-zinc-800 focus:outline-none focus:border-emerald-500"
                  />
                  {glossaryQuery && (
                    <button
                      onClick={() => { setGlossaryQuery(""); setGlossaryResult(null); }}
                      className="h-11 w-11 rounded-full border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200 flex items-center justify-center transition-all"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {(!glossaryQuery || glossaryQuery.length < 2) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="text-[10px] text-zinc-500 uppercase font-semibold">Try searching:</span>
                    {["maltodextrin", "msg", "palm oil", "carrageenan", "aspartame"].map((word) => (
                      <button
                        key={word}
                        onClick={() => handleGlossarySearch(word)}
                        className="px-2.5 py-1 rounded-full bg-zinc-950 border border-zinc-850 hover:border-zinc-700 text-[10px] text-zinc-400 hover:text-zinc-200 font-semibold capitalize transition-all"
                      >
                        {word}
                      </button>
                    ))}
                  </div>
                )}

                {glossaryResult && (
                  <div className="mt-2 p-5 rounded-xl border border-zinc-850 bg-zinc-950/40 flex flex-col gap-4 animate-fade-in">
                    {glossaryResult.notFound ? (
                      <div className="flex items-start gap-3 text-zinc-400">
                        <HelpCircle className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-semibold text-zinc-300">Ingredient not found in local database</p>
                          <p className="text-[11px] text-zinc-550 mt-1">
                            We couldn't locate "{glossaryResult.name}" in our safety database.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        <div className="flex justify-between items-center flex-wrap gap-2">
                          <span className="font-extrabold text-base text-zinc-100 capitalize">{glossaryResult.name}</span>
                          <span className={`inline-flex items-center gap-1 px-3 py-0.5 rounded text-xs font-bold border ${getRiskColor(glossaryResult.risk)}`}>
                            {getRiskIcon(glossaryResult.risk)}
                            {glossaryResult.risk} Risk
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-xs text-zinc-400 mt-1">
                          <div>
                            <span className="text-[10px] uppercase text-zinc-600 block">Category</span>
                            <span className="font-semibold text-zinc-300">{glossaryResult.category}</span>
                          </div>
                        </div>

                        <div className="text-xs text-zinc-350 leading-relaxed border-t border-zinc-900/60 pt-3">
                          {glossaryResult.explanation}
                        </div>

                        {glossaryResult.swaps && glossaryResult.swaps.length > 0 && (
                          <div className="mt-2 border-t border-zinc-900/60 pt-3">
                            <span className="text-[10px] uppercase text-zinc-500 font-extrabold block mb-2">Recommended Swaps</span>
                            <p className="text-[11px] text-zinc-400 italic mb-2">{glossaryResult.swapReason}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {glossaryResult.swaps.map((swap: string) => (
                                <span key={swap} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  {swap}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FLOATING AI ASSISTANT DRAWER PANEL */}
          {appTab === "scan" && analysisData && (
            <>
              {/* Trigger Button */}
              <button
                onClick={() => setChatOpen(!chatOpen)}
                className="fixed bottom-6 right-4 sm:right-6 z-50 w-14 h-14 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-xl shadow-emerald-550/20 hover:scale-105 active:scale-95 transition-all group border border-emerald-400"
              >
                {chatOpen ? <X className="w-6 h-6" /> : <MessageSquare className="w-6 h-6 stroke-[2]" />}
                <span className="absolute inset-0 rounded-full bg-emerald-400/20 animate-ping -z-10 group-hover:animate-none"></span>
              </button>

              {/* Chat Window Panel */}
              {chatOpen && (
                <div className="fixed bottom-24 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-96 max-w-[420px] h-[500px] rounded-2xl border border-zinc-900 bg-zinc-950 flex flex-col overflow-hidden shadow-2xl glow-primary">

                  {/* Chat header */}
                  <div className="p-4 bg-zinc-900 border-b border-zinc-800 flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div>
                      <div className="font-bold text-sm">NutriQ Coach</div>
                      <div className="text-[10px] text-emerald-400 font-semibold uppercase flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                        AI Support Active
                      </div>
                    </div>
                  </div>

                  {/* Message thread */}
                  <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                    {chatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex flex-col max-w-[85%] ${
                          msg.sender === "user" ? "self-end items-end" : "self-start items-start"
                        }`}
                      >
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-xs leading-normal ${
                            msg.sender === "user"
                              ? "bg-emerald-500 text-black rounded-tr-none font-medium"
                              : "bg-zinc-900 text-zinc-200 rounded-tl-none border border-zinc-850"
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="self-start flex items-center gap-2 p-2 rounded-xl bg-zinc-900/50 border border-zinc-850 text-xs text-zinc-500">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                        Analyzing context...
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Suggestion Prompt Pills */}
                  <div className="px-4 py-2 flex gap-1.5 overflow-x-auto scrollbar-none border-t border-zinc-900/60 bg-zinc-950/20">
                    {[
                      "Is this okay for weight loss?",
                      "Is this okay for diabetics?",
                      "Why is sodium harmful?",
                      "What is maltodextrin?"
                    ].map((pill) => (
                      <button
                        key={pill}
                        onClick={() => {
                          setChatInput(pill);
                        }}
                        className="px-2.5 py-1 rounded-full bg-zinc-900 hover:bg-zinc-850 border border-zinc-850 text-[10px] font-semibold text-zinc-400 hover:text-zinc-200 transition-all whitespace-nowrap"
                      >
                        {pill}
                      </button>
                    ))}
                  </div>

                  {/* Input form */}
                  <form onSubmit={handleChatSubmit} className="p-3 bg-zinc-900 border-t border-zinc-850 flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask your AI Coach..."
                      className="flex-1 bg-zinc-950 text-xs text-zinc-100 rounded-full px-4 h-9 border border-zinc-800 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading}
                      className="h-9 px-4 rounded-full bg-emerald-500 text-black font-bold text-xs hover:bg-emerald-400 active:scale-95 transition-all flex items-center justify-center shrink-0 disabled:opacity-50"
                    >
                      Send
                    </button>
                  </form>

                </div>
              )}
            </>
          )}

        </main>
      )}

      {/* Footer */}
      <footer className="border-t border-zinc-900 py-8 text-center text-xs text-zinc-500 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>© 2026 Nutr<span className="text-emerald-400 font-extrabold text-[1.15em] ml-0.5">IQ</span> AI. All rights reserved.</div>
          <div className="flex gap-4">
            <a href="#" className="hover:underline">Privacy Policy</a>
            <a href="#" className="hover:underline">Terms of Service</a>
            <a href="#" className="hover:underline">Scientific Sources</a>
          </div>
        </div>
      </footer>

      {/* PRODUCT COMPARISON MODAL */}
      {showCompareModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-zinc-900 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-zinc-900 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base sm:text-lg">Product Comparison Matrix</h3>
              </div>
              <button
                onClick={() => {
                  setShowCompareModal(false);
                  setCompareTarget(null);
                }}
                className="text-zinc-500 hover:text-zinc-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
              {!compareTarget ? (
                /* SELECTOR SCREEN */
                <div className="flex flex-col gap-4">
                  <div>
                    <h4 className="font-bold text-sm text-zinc-200">Select a scan from your history to compare:</h4>
                    <p className="text-xs text-zinc-500 mt-0.5 font-medium">Choose a product to compare side-by-side with {analysisData?.filename}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {scanHistory
                      .filter((entry) => entry.filename !== analysisData?.filename)
                      .map((entry) => (
                        <button
                          key={entry.id}
                          onClick={() => setCompareTarget(entry)}
                          className="text-left p-4 rounded-xl border border-zinc-800 bg-zinc-900/20 hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all flex gap-3 group"
                        >
                          <div className="w-10 h-10 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center overflow-hidden shrink-0">
                            {entry.previewUrl ? (
                              <img src={entry.previewUrl} alt={entry.filename} className="w-full h-full object-cover" />
                            ) : (
                              <HeartPulse className="w-5 h-5 text-zinc-700" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-zinc-200 truncate group-hover:text-emerald-300 transition-colors">
                              {entry.filename}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${getRiskBadgeColor(entry.riskLabel)}`}>
                                {entry.riskLabel}
                              </span>
                              <span className="text-[10px] text-zinc-500">Score: {entry.healthScore}/100</span>
                            </div>
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              ) : (
                /* COMPARISON RESULTS SCREEN */
                <div className="flex flex-col gap-6">
                  {/* Change Product Button */}
                  <div className="flex justify-start">
                    <button
                      onClick={() => setCompareTarget(null)}
                      className="text-xs text-zinc-400 hover:text-emerald-400 font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      ← Choose a different product to compare
                    </button>
                  </div>

                  {/* Winner Banner */}
                  {(() => {
                    const scoreA = calculateHealthScore(analysisData);
                    const scoreB = compareTarget.healthScore;
                    const nameA = analysisData.filename || "Current Scan";
                    const nameB = compareTarget.filename || "Compare Target";
                    const winnerName = scoreA >= scoreB ? nameA : nameB;
                    
                    return (
                      <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex items-start gap-3">
                        <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wide">AI recommendation</h4>
                          <p className="text-sm text-zinc-200 font-semibold mt-1">
                            {scoreA === scoreB 
                              ? `Both products are rated equally at ${scoreA}/100!` 
                              : `🏆 ${winnerName} is the healthier choice!`}
                          </p>
                          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                            {getComparisonSummary(analysisData, compareTarget.data)}
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Grid Side-by-Side Metadata Cards */}
                  <div className="grid grid-cols-2 gap-4">
                    {/* Active Product */}
                    <div className="p-4 rounded-xl border border-zinc-900 bg-zinc-900/10 flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                          {filePreview ? (
                            <img src={filePreview} alt="Active Preview" className="w-full h-full object-contain" />
                          ) : (
                            <HeartPulse className="w-6 h-6 text-zinc-700" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider block">Active Product</span>
                          <span className="text-xs font-bold text-zinc-200 truncate block">{analysisData.filename}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        <div className="text-center bg-zinc-950/60 border border-zinc-850 px-3 py-1.5 rounded-lg flex-1">
                          <span className="text-[9px] text-zinc-500 block uppercase">Health Score</span>
                          <span className="text-base font-extrabold text-emerald-400">{calculateHealthScore(analysisData)}</span>
                        </div>
                        <div className="text-center bg-zinc-950/60 border border-zinc-850 px-3 py-1.5 rounded-lg flex-1">
                          <span className="text-[9px] text-zinc-500 block uppercase">Risk Level</span>
                          <span className="text-[10px] font-bold text-zinc-300 truncate block mt-0.5 capitalize">{analysisData.ml_prediction?.risk_label}</span>
                        </div>
                      </div>
                    </div>

                    {/* Compare Target Product */}
                    <div className="p-4 rounded-xl border border-zinc-900 bg-zinc-900/10 flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                          {compareTarget.previewUrl ? (
                            <img src={compareTarget.previewUrl} alt="Target Preview" className="w-full h-full object-contain" />
                          ) : (
                            <HeartPulse className="w-6 h-6 text-zinc-700" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] text-zinc-500 font-semibold uppercase tracking-wider block">Compared Product</span>
                          <span className="text-xs font-bold text-zinc-200 truncate block">{compareTarget.filename}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        <div className="text-center bg-zinc-950/60 border border-zinc-850 px-3 py-1.5 rounded-lg flex-1">
                          <span className="text-[9px] text-zinc-500 block uppercase">Health Score</span>
                          <span className="text-base font-extrabold text-emerald-400">{compareTarget.healthScore}</span>
                        </div>
                        <div className="text-center bg-zinc-950/60 border border-zinc-850 px-3 py-1.5 rounded-lg flex-1">
                          <span className="text-[9px] text-zinc-500 block uppercase">Risk Level</span>
                          <span className="text-[10px] font-bold text-zinc-300 truncate block mt-0.5 capitalize">{compareTarget.riskLabel}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* comparative Nutrient Matrix */}
                  <div className="border border-zinc-900 bg-zinc-900/20 rounded-xl p-5 flex flex-col gap-4">
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Comparative Nutritional Metrics</h4>
                    
                    <div className="flex flex-col gap-4">
                      {(() => {
                        const nutrA = analysisData.normalized_nutrition || {};
                        const nutrB = compareTarget.data.normalized_nutrition || {};
                        const metrics = [
                          { key: "calories",    label: "Energy (kcal)",    max: 2000 },
                          { key: "total_carbs", label: "Carbs (g)",        max: 275 },
                          { key: "total_fat",   label: "Fats (g)",         max: 78 },
                          { key: "protein",     label: "Protein (g)",      max: 50 },
                          { key: "sugar",       label: "Sugars (g)",       max: 50 },
                          { key: "sodium",      label: "Sodium (mg)",      max: 2300 },
                          { key: "fiber",       label: "Fiber (g)",        max: 28 },
                        ];

                        return metrics.map((metric) => {
                          const valA = nutrA[metric.key] || 0;
                          const valB = nutrB[metric.key] || 0;
                          const pctA = Math.min(100, (valA / metric.max) * 100);
                          const pctB = Math.min(100, (valB / metric.max) * 100);

                          return (
                            <div key={metric.key} className="flex flex-col gap-1.5 pb-3 border-b border-zinc-900/40 last:border-b-0 last:pb-0">
                              <span className="text-xs font-semibold text-zinc-400">{metric.label}</span>
                              <div className="grid grid-cols-2 gap-4">
                                {/* Product A Bar */}
                                <div className="flex flex-col gap-1">
                                  <div className="flex justify-between text-[10px]">
                                    <span className="text-zinc-500">Active</span>
                                    <span className="text-zinc-200 font-bold">{valA}</span>
                                  </div>
                                  <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden border border-zinc-850">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pctA}%` }}></div>
                                  </div>
                                </div>
                                {/* Product B Bar */}
                                <div className="flex flex-col gap-1">
                                  <div className="flex justify-between text-[10px]">
                                    <span className="text-zinc-500">Compared</span>
                                    <span className="text-zinc-200 font-bold">{valB}</span>
                                  </div>
                                  <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden border border-zinc-850">
                                    <div className="h-full bg-zinc-600 rounded-full" style={{ width: `${pctB}%` }}></div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-zinc-900 flex justify-end bg-zinc-950/40">
              <button
                onClick={() => {
                  setShowCompareModal(false);
                  setCompareTarget(null);
                }}
                className="h-9 px-5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── AUTH MODAL ──────────────────────────────────────────────────────── */}
      {showAuthModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setShowAuthModal(false)}
          />
          {/* Panel */}
          <div className="relative w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/60 p-8 flex flex-col gap-6 animate-[fadeSlideIn_0.25s_ease_both]">
            {/* Close */}
            <button
              onClick={() => setShowAuthModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full border border-zinc-800 bg-zinc-900 flex items-center justify-center text-zinc-400 hover:text-zinc-100 transition"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Logo */}
            <div className="flex flex-col items-center gap-2">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center glow-primary">
                <Lock className="w-6 h-6 text-black stroke-[2.5]" />
              </div>
              <h2 className="text-xl font-bold text-white">
                {authMode === "login" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="text-zinc-400 text-sm text-center">
                {authMode === "login"
                  ? "Sign in to save scans to the cloud."
                  : "Register to unlock cloud-saved scan history."}
              </p>
            </div>

            {/* Toggle */}
            <div className="flex rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900">
              {(["login", "register"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => { setAuthMode(mode); setAuthError(null); }}
                  className={`flex-1 py-2.5 text-sm font-semibold transition-colors ${
                    authMode === mode
                      ? "bg-emerald-500 text-black"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {mode === "login" ? "Login" : "Register"}
                </button>
              ))}
            </div>

            {/* Fields */}
            <div className="flex flex-col gap-3">
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  id="auth-email"
                  type="email"
                  placeholder="Email address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAuthSubmit()}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 placeholder-zinc-600 text-sm focus:outline-none focus:border-emerald-500/50 transition"
                />
              </div>
              {authMode === "register" && (
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input
                    id="auth-username"
                    type="text"
                    placeholder="Username"
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAuthSubmit()}
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 placeholder-zinc-600 text-sm focus:outline-none focus:border-emerald-500/50 transition"
                  />
                </div>
              )}
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  id="auth-password"
                  type={authShowPassword ? "text" : "password"}
                  placeholder="Password (min 6 chars)"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAuthSubmit()}
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 placeholder-zinc-600 text-sm focus:outline-none focus:border-emerald-500/50 transition"
                />
                <button
                  type="button"
                  onClick={() => setAuthShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition"
                >
                  {authShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Error */}
            {authError && (
              <div className="flex items-center gap-2 text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {authError}
              </div>
            )}

            {/* Submit */}
            <button
              id="auth-submit-btn"
              onClick={handleAuthSubmit}
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {authLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : authMode === "login" ? (
                <><LogIn className="w-4 h-4" /> Sign In</>
              ) : (
                <><User className="w-4 h-4" /> Create Account</>
              )}
            </button>

            {/* Divider */}
            <div className="flex items-center my-0.5">
              <div className="flex-1 h-px bg-zinc-800"></div>
              <span className="px-3 text-zinc-500 text-xs">or</span>
              <div className="flex-1 h-px bg-zinc-800"></div>
            </div>

            {/* Google Login Button */}
            <div className="w-full flex justify-center py-0.5">
              <div id="google-login-btn-container" className="w-full max-w-[384px] min-h-[40px] flex justify-center"></div>
            </div>

          </div>
        </div>
      )}

      {/* ─── CLOUD HISTORY PANEL ─────────────────────────────────────────────── */}
      {showCloudHistory && authUser && (
        <div className="fixed inset-0 z-[90] flex items-start justify-end p-4 pt-20">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowCloudHistory(false)}
          />
          {/* Panel */}
          <div className="relative w-full max-w-sm h-[calc(100vh-6rem)] rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/60 flex flex-col overflow-hidden animate-[fadeSlideIn_0.2s_ease_both]">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-900">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-sm text-zinc-100">Cloud Scan History</span>
                <span className="text-[10px] font-bold bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded-full">
                  {authUser.username}
                </span>
              </div>
              <button
                onClick={() => setShowCloudHistory(false)}
                className="w-7 h-7 rounded-full border border-zinc-800 bg-zinc-900 flex items-center justify-center text-zinc-400 hover:text-zinc-100 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
              {cloudHistoryLoading ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-500">
                  <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
                  <span className="text-sm">Loading your scans...</span>
                </div>
              ) : cloudHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-zinc-500 text-center">
                  <Cloud className="w-10 h-10 text-zinc-800" />
                  <p className="text-sm font-medium">No cloud scans yet.</p>
                  <p className="text-xs text-zinc-600">Scan a label while logged in to save it here.</p>
                </div>
              ) : (
                cloudHistory.map((scan: any) => {
                  const riskColor =
                    scan.risk_label?.includes("High")
                      ? "text-red-400 border-red-500/20 bg-red-500/5"
                      : scan.risk_label?.includes("Moderate")
                      ? "text-amber-400 border-amber-500/20 bg-amber-500/5"
                      : "text-emerald-400 border-emerald-500/20 bg-emerald-500/5";
                  return (
                    <div
                      key={scan.id}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 flex flex-col gap-2 fade-slide-in"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-zinc-200 truncate">{scan.filename || "Untitled"}</p>
                          <p className="text-[10px] text-zinc-600 mt-0.5">
                            {new Date(scan.created_at).toLocaleString()}
                          </p>
                        </div>
                        <button
                          onClick={() => deleteCloudScan(scan.id)}
                          className="shrink-0 w-6 h-6 flex items-center justify-center text-zinc-600 hover:text-red-400 transition"
                          title="Delete scan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${riskColor}`}>
                          {scan.risk_label || "Unknown"}
                        </span>
                        {scan.health_score && (
                          <span className="text-[10px] font-semibold text-zinc-400">
                            Score: <span className="text-emerald-400">{scan.health_score}/100</span>
                          </span>
                        )}
                        <span className="text-[10px] text-zinc-600 ml-auto">
                          {Math.round((scan.confidence || 0) * 100)}% conf
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
