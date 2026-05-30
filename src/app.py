import os
# Suppress TensorFlow logging warnings for clean experience
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import streamlit as st
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
from recommender import AIBaristaRecommender
import explainability

# Page Configuration for modern premium aesthetic
st.set_page_config(
    page_title="BrewSense AI — Coffee Intelligence",
    page_icon="☕",
    layout="wide"
)

# Custom Styling optimized for Dark Theme (#0E1117 background and #B87333 copper accent)
st.markdown("""
<style>
    .main-title {
        font-family: 'Outfit', 'Inter', sans-serif;
        color: #B87333;
        font-size: 3rem;
        font-weight: 800;
        margin-bottom: 0.1rem;
        text-align: center;
    }
    .tagline {
        color: #FAFAFA;
        font-size: 1.3rem;
        text-align: center;
        margin-bottom: 2rem;
        font-style: italic;
    }
    .metric-container {
        background-color: #1C1F26;
        padding: 1.5rem;
        border-radius: 10px;
        border: 1px solid #2C303B;
        text-align: center;
        margin-bottom: 1.5rem;
    }
    .metric-title {
        color: #B87333;
        font-weight: bold;
        font-size: 1.1rem;
        margin-bottom: 0.5rem;
    }
    .metric-value {
        color: #FAFAFA;
        font-size: 0.95rem;
    }
    .recommendation-card {
        background-color: #1C1F26;
        padding: 1.8rem;
        border-radius: 12px;
        border-left: 6px solid #B87333;
        margin-bottom: 1.5rem;
        color: #FAFAFA;
    }
    .coffee-title {
        font-size: 1.8rem;
        font-weight: 600;
        color: #B87333;
        margin-bottom: 0.8rem;
    }
    .brewing-guide {
        background-color: #1C1F26;
        padding: 1.2rem;
        border-radius: 8px;
        border: 1px solid #2C303B;
        margin-top: 1rem;
        color: #FAFAFA;
    }
    .explain-card {
        background-color: #161920;
        padding: 1.5rem;
        border-radius: 10px;
        border: 1px dashed #B87333;
        margin-top: 1.5rem;
        margin-bottom: 1.5rem;
    }
</style>
""", unsafe_allow_html=True)

# Helper to render radar chart inside Streamlit (adapted for dark mode)
def generate_streamlit_radar(categories, scores):
    N = len(categories)
    angles = [n / float(N) * 2 * np.pi for n in range(N)]
    angles += angles[:1]
    
    # Set dark background figure
    fig, ax = plt.subplots(figsize=(5.5, 5.5), subplot_kw=dict(polar=True))
    fig.patch.set_facecolor('#0E1117')
    ax.set_facecolor('#1C1F26')
    
    # Custom colors and styles matching Dark Theme
    plt.xticks(angles[:-1], categories, color='#FAFAFA', size=10, weight='semibold')
    ax.set_rlabel_position(0)
    plt.yticks([20, 40, 60, 80, 100], ["20", "40", "60", "80", "100"], color="#B87333", size=8)
    plt.ylim(0, 100)
    
    values = list(scores)
    values += values[:1]
    
    ax.plot(angles, values, linewidth=2.5, linestyle='solid', color='#B87333', label="Predicted Notes")
    ax.fill(angles, values, '#B87333', alpha=0.35)
    
    ax.spines['polar'].set_color('#2C303B')
    ax.grid(color='#2C303B', linestyle='--', alpha=0.7)
    
    plt.title("Expected Coffee Flavor Profile", size=13, color='#B87333', weight='bold', pad=20)
    plt.tight_layout()
    return fig

# Main Landing Page Hero Section
st.markdown('<div class="main-title">☕ BrewSense AI</div>', unsafe_allow_html=True)
st.markdown('<div class="tagline">"AI-Powered Coffee Intelligence for Personalized Brewing Experiences"</div>', unsafe_allow_html=True)

# Capabilities Metric Cards (Landing Page Upgrade)
mcol1, mcol2, mcol3 = st.columns(3)
with mcol1:
    st.markdown("""
    <div class="metric-container">
        <div class="metric-title">🎯 Satisfaction Prediction</div>
        <div class="metric-value">Dense Neural Network Regressor forecasting coffee satisfaction (1-10) with 84%+ variance explanation.</div>
    </div>
    """, unsafe_allow_html=True)
with mcol2:
    st.markdown("""
    <div class="metric-container">
        <div class="metric-title">🔬 Flavor Profiling</div>
        <div class="metric-value">Multi-output Neural Network predicting 6 flavor notes (Chocolate, Nutty, Caramel, Floral, Fruity, Citrus).</div>
    </div>
    """, unsafe_allow_html=True)
with mcol3:
    st.markdown("""
    <div class="metric-container">
        <div class="metric-title">🧠 Barista Recommendations</div>
        <div class="metric-value">Search space ranking engine scoring 300 coffee configurations to match your biological and mental state.</div>
    </div>
    """, unsafe_allow_html=True)

# Cache the model loading so it only initializes once
@st.cache_resource(show_spinner="Initializing BrewSense Intelligence...")
def load_barista():
    try:
        # Dry-run initialization of SHAP engine to cache explainer
        explainability.init_explainability_engine()
        return AIBaristaRecommender()
    except Exception as e:
        st.error(f"Error loading BrewSense AI models: {e}. Make sure you run train.py and flavor_train.py first!")
        return None

barista = load_barista()

if barista:
    # Sidebar for User State input
    st.sidebar.header("📋 Your Current State")
    
    mood = st.sidebar.selectbox(
        "Current Mood",
        options=["Focused", "Relaxed", "Happy", "Tired", "Stressed"]
    )
    
    time_of_day = st.sidebar.selectbox(
        "Time of Day",
        options=["Morning", "Afternoon", "Evening"]
    )
    
    sleep_hours = st.sidebar.slider(
        "Sleep Last Night (Hours)",
        min_value=0.0,
        max_value=10.0,
        value=7.0,
        step=0.5
    )
    
    energy_level = st.sidebar.slider(
        "Energy Level",
        min_value=1,
        max_value=10,
        value=5
    )
    
    stress_level = st.sidebar.slider(
        "Stress Level",
        min_value=1,
        max_value=10,
        value=4
    )
    
    get_rec = st.sidebar.button("Get AI Coffee Recommendation", type="primary", use_container_width=True)
    
    # Check if recommendation was requested
    if get_rec or 'first_run' not in st.session_state:
        st.session_state['first_run'] = True
        
        user_state = {
            "Mood": mood,
            "Energy Level": energy_level,
            "Stress Level": stress_level,
            "Sleep Hours": sleep_hours,
            "Time Of Day": time_of_day
        }
        
        with st.spinner("Analyzing coffee profile combinations..."):
            res = barista.recommend(user_state)
            
        # Display Results
        col1, col2 = st.columns([1.2, 1.0])
        
        with col1:
            st.subheader("Your Custom Coffee Recommendation")
            coffee = res["recommended_coffee"]
            expected_sat = res["expected_satisfaction"]
            brew = res["optimal_brewing"]
            
            # Sleep hygiene guard notice
            if res.get("sleep_warning"):
                st.warning("⚠️ Sleep Hygiene Guard: Late night caffeine detected while stressed or sleep-deprived. We recommend using Decaffeinated Beans for this recipe to protect your sleep cycle.")
            
            # Metric highlight
            st.metric(
                label="Expected Satisfaction Score", 
                value=f"{expected_sat:.1f} / 10.0", 
                delta="Highly Recommended" if expected_sat >= 8.0 else None
            )
            
            # Recommendation Card
            card_html = f"""
            <div class="recommendation-card">
                <div class="coffee-title">🌿 {coffee['Bean Origin']} Coffee</div>
                <p><strong>Roast Level:</strong> {coffee['Roast Level']}</p>
                <p><strong>Brewing Method:</strong> {coffee['Brewing Method']}</p>
                <p><strong>Milk:</strong> {coffee['Milk']}</p>
                <p><strong>Sugar:</strong> {coffee['Sugar']}</p>
            </div>
            """
            st.markdown(card_html, unsafe_allow_html=True)
            
            # Brewing parameters guide
            st.subheader("Barista Brewing Guide")
            st.markdown(f"""
            <div class="brewing-guide">
                <p>💡 Use these recipe details to extract the optimal flavor profile from these beans:</p>
                <ul>
                    <li><strong>Grind Size:</strong> {brew['Grind Size']}</li>
                    <li><strong>Water Temperature:</strong> {brew['Water Temperature']} C</li>
                    <li><strong>Processing Method:</strong> {brew['Processing Method']}</li>
                </ul>
            </div>
            """, unsafe_allow_html=True)

            # Interactive Extraction Timer
            st.subheader("⏱️ Extraction Timer")
            method = coffee["Brewing Method"]
            timer_map = {
                "Espresso": 30,
                "Pour Over": 180,
                "French Press": 240,
                "Aeropress": 90
            }
            
            if method == "Cold Brew":
                st.info("❄️ Cold Brew requires 12-24 hours of slow steeping. No active extraction timer necessary!")
            else:
                duration = timer_map.get(method, 60)
                if st.button(f"Start {method} Timer ({duration}s)", use_container_width=True):
                    import time
                    timer_placeholder = st.empty()
                    progress_bar = st.progress(0.0)
                    for secs_left in range(duration, -1, -1):
                        mins, secs = divmod(secs_left, 60)
                        timer_placeholder.markdown(f"⏳ **Extraction Time Remaining**: `{mins:02d}:{secs:02d}`")
                        progress_bar.progress(float(duration - secs_left) / duration)
                        time.sleep(1)
                    timer_placeholder.success("🎉 Extraction Complete! Pour and enjoy your perfect cup of coffee!")
                    progress_bar.empty()
            
        with col2:
            st.subheader("Flavor Profile Analysis")
            # Generate and display Matplotlib polar radar chart
            flavors = res["expected_flavors"]
            fig = generate_streamlit_radar(
                categories=list(flavors.keys()),
                scores=list(flavors.values())
            )
            st.pyplot(fig)
            
        # ========================================================
        # UPGRADE 1: SHAP Explainability Layer ("Why This Coffee?")
        # ========================================================
        st.divider()
        st.subheader("🕵️ Why This Coffee? (AI Model Explainability)")
        
        with st.spinner("Calculating model SHAP values..."):
            shap_data = explainability.explain_recommendation(user_state, coffee)
            reasoning = explainability.generate_reasoning(shap_data)
            explainability.save_shap_plots(user_state, coffee)
            
        # Display human explanation box
        st.markdown(f"""
        <div class="explain-card">
            <h4>🧠 Model Decision Reasoning:</h4>
            <p>{reasoning}</p>
        </div>
        """, unsafe_allow_html=True)
        
        # Display SHAP Visualizations in columns
        shcol1, shcol2 = st.columns(2)
        with shcol1:
            st.image(
                "plots/shap_bar.png", 
                caption="Top Contributing Features (SHAP Value Bar Chart)",
                use_column_width=True
            )
        with shcol2:
            st.image(
                "plots/shap_summary.png", 
                caption="Satisfaction Score Prediction Journey (SHAP Waterfall Chart)",
                use_column_width=True
            )
else:
    st.info("Please train the neural networks before running the application.")
