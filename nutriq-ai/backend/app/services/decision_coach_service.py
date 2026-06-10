def generate_risk_summary(ml_features):
    summaries = []

    if ml_features["high_sugar_flag"]:
        summaries.append("higher sugar content")

    if ml_features["high_sodium_flag"]:
        summaries.append("higher sodium content")

    if ml_features["high_calorie_flag"]:
        summaries.append("calorie-dense composition")

    if ml_features["has_processed_carbs"]:
        summaries.append("processed carbohydrate ingredients")

    if ml_features["has_artificial_additive"]:
        summaries.append("artificial additives")

    if not summaries:
        return "This product appears relatively balanced for occasional consumption."

    joined = ", ".join(summaries)

    return f"This product shows {joined}."


def generate_smart_actions(ml_features):
    actions = []

    if ml_features["high_sugar_flag"]:
        actions.append("Pair with protein or fiber to slow rapid sugar absorption.")

    if ml_features["high_sodium_flag"]:
        actions.append("Balance the rest of the day with lower-sodium food choices.")

    if ml_features["high_calorie_flag"]:
        actions.append("Treat this more mindfully if eaten frequently.")

    if ml_features["has_processed_carbs"]:
        actions.append("Avoid consuming this alone on an empty stomach.")

    if not actions:
        actions.append("No major action needed for occasional moderate intake.")

    return actions


def generate_portion_guidance(ml_features):
    guidance = []

    if ml_features["high_calorie_flag"]:
        guidance.append("A smaller portion may be a smarter choice than the full serving.")

    if ml_features["high_sugar_flag"]:
        guidance.append("Avoid repeated servings in one sitting.")

    if ml_features["high_sodium_flag"]:
        guidance.append("Be mindful if combining with other salty foods.")

    if not guidance:
        guidance.append("Standard serving portions may be reasonable for occasional use.")

    return guidance


def generate_pairing_suggestions(ml_features):
    suggestions = []

    if ml_features["high_sugar_flag"] or ml_features["has_processed_carbs"]:
        suggestions.append("Pair with protein-rich foods like yogurt, eggs, or nuts.")
        suggestions.append("Adding fiber-rich foods may improve satiety.")

    if ml_features["high_sodium_flag"]:
        suggestions.append("Pair with potassium-rich whole foods where appropriate.")

    if not suggestions:
        suggestions.append("No special pairing required.")

    return suggestions


def generate_timing_guidance(ml_features):
    timing = []

    if ml_features["high_sugar_flag"]:
        timing.append("Frequent late-night sugary snacking may be less ideal.")

    if ml_features["high_calorie_flag"]:
        timing.append("Frequent passive snacking while distracted may increase overconsumption.")

    if ml_features["high_sodium_flag"]:
        timing.append("Avoid stacking multiple salty processed foods in a short window.")

    if not timing:
        timing.append("No specific timing concerns for occasional intake.")

    return timing


def generate_healthier_swaps(ml_features):
    swaps = []

    if ml_features["high_sugar_flag"]:
        swaps.extend([
            "Fresh fruit with yogurt",
            "Lower-sugar alternatives",
            "High-fiber snack options"
        ])

    if ml_features["high_sodium_flag"]:
        swaps.extend([
            "Roasted makhana",
            "Air-popped popcorn",
            "Unsalted nuts"
        ])

    if ml_features["has_processed_carbs"]:
        swaps.extend([
            "Whole grain snack options",
            "Oats-based alternatives"
        ])

    if ml_features["high_calorie_flag"]:
        swaps.extend([
            "Protein-rich lighter snacks",
            "Smaller snack portions"
        ])

    swaps = list(set(swaps))

    if not swaps:
        swaps.append("No obvious swap needed for occasional balanced intake.")

    return swaps


def generate_after_eating_support(ml_features):
    support = []

    if ml_features["high_sugar_flag"]:
        support.append("A short walk may support post-meal glucose handling.")
        support.append("Avoid immediately stacking another sugary food.")

    if ml_features["high_sodium_flag"]:
        support.append("Hydrate steadily through the day.")
        support.append("Prefer lighter lower-sodium meals afterward.")

    if ml_features["high_calorie_flag"]:
        support.append("Balance later meals thoughtfully instead of overcompensating.")

    if not support:
        support.append("No special after-eating action needed.")

    return support


def generate_ingredient_watchouts(ingredient_insights):
    watchouts = []

    for insight in ingredient_insights:
        category = insight.get("category", "").lower()

        if "preservative" in category:
            watchouts.append("Contains preservatives.")

        elif "artificial sweetener" in category:
            watchouts.append("Contains artificial sweeteners.")

        elif "processed carbohydrate" in category:
            watchouts.append("Contains rapidly digestible processed carbohydrates.")

        elif "refined oil" in category:
            watchouts.append("Contains refined oils.")

        elif "artificial additive" in category:
            watchouts.append("Contains artificial additives.")

    watchouts = list(set(watchouts))

    if not watchouts:
        watchouts.append("No major ingredient watchouts identified from detected ingredients.")

    return watchouts


def generate_positive_signals(ml_features):
    positives = []

    if ml_features["protein"] >= 10:
        positives.append("Contains a meaningful amount of protein.")

    if ml_features["fiber"] >= 5:
        positives.append("Provides useful dietary fiber.")

    if not ml_features["high_sugar_flag"]:
        positives.append("Sugar content does not appear excessively high.")

    if not ml_features["high_sodium_flag"]:
        positives.append("Sodium content does not appear excessively high.")

    if not positives:
        positives.append("No major standout positives identified.")

    return positives


def generate_consumption_frequency_advice(ml_features):
    advice = []

    if (
        ml_features["high_sugar_flag"]
        or ml_features["high_sodium_flag"]
        or ml_features["high_calorie_flag"]
    ):
        advice.append("Better suited for occasional rather than routine daily consumption.")

    if ml_features["has_artificial_additive"]:
        advice.append("Frequent dependence on heavily processed foods may be worth moderating.")

    if not advice:
        advice.append("Appears acceptable for occasional balanced consumption.")

    return advice


def generate_disclaimer():
    return (
        "Nutriq provides educational food insights only and does not replace "
        "professional medical advice."
    )


def generate_decision_coaching(ml_features, ingredient_insights):
    return {
        "risk_summary": generate_risk_summary(ml_features),
        "smart_actions": generate_smart_actions(ml_features),
        "portion_guidance": generate_portion_guidance(ml_features),
        "pairing_suggestions": generate_pairing_suggestions(ml_features),
        "timing_guidance": generate_timing_guidance(ml_features),
        "healthier_swaps": generate_healthier_swaps(ml_features),
        "after_eating_support": generate_after_eating_support(ml_features),
        "ingredient_watchouts": generate_ingredient_watchouts(ingredient_insights),
        "positive_signals": generate_positive_signals(ml_features),
        "consumption_frequency_advice": generate_consumption_frequency_advice(ml_features),
        "disclaimer": generate_disclaimer()
    }