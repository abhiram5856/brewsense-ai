import os
# Suppress TensorFlow logging warnings for clean experience
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import streamlit as st
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
from recommender import AIBaristaRecommender

# Page Configuration for modern premium aesthetic
st.set_page_config(
    page_title="BrewSense AI — AI Barista",
    page_icon="☕",
    layout="wide"
)

# Custom Styling for modern typography and colors
st.markdown("""
<style>
    .main-title {
        font-family: 'Outfit', 'Inter', sans-serif;
        color: #3e2723;
        font-size: 2.8rem;
        font-weight: 700;
        margin-bottom: 0.2rem;
    }
    .subtitle {
        color: #795548;
        font-size: 1.2rem;
        margin-bottom: 2rem;
    }
    .recommendation-card {
        background-color: #efebe9;
        padding: 1.8rem;
        border-radius: 12px;
        border-left: 6px solid #8d6e63;
        margin-bottom: 1.5rem;
    }
    .coffee-title {
        font-size: 1.8rem;
        font-weight: 600;
        color: #4e342e;
        margin-bottom: 0.8rem;
    }
    .brewing-guide {
        background-color: #f5f5f5;
        padding: 1.2rem;
        border-radius: 8px;
        margin-top: 1rem;
    }
</style>
""", unsafe_allow_html=True)

# Helper to render radar chart inside Streamlit
def generate_streamlit_radar(categories, scores):
    N = len(categories)
    angles = [n / float(N) * 2 * np.pi for n in range(N)]
    angles += angles[:1]
    
    fig, ax = plt.subplots(figsize=(6, 6), subplot_kw=dict(polar=True))
    
    # Custom colors and styles for premium aesthetic
    plt.xticks(angles[:-1], categories, color='#3e2723', size=11, weight='semibold')
    ax.set_rlabel_position(0)
    plt.yticks([20, 40, 60, 80, 100], ["20", "40", "60", "80", "100"], color="#795548", size=8)
    plt.ylim(0, 100)
    
    values = list(scores)
    values += values[:1]
    
    ax.plot(angles, values, linewidth=2.5, linestyle='solid', color='#8d6e63', label="Predicted Notes")
    ax.fill(angles, values, '#bcaaa4', alpha=0.45)
    
    ax.spines['polar'].set_color('#d7ccc8')
    ax.grid(color='#d7ccc8', linestyle='--', alpha=0.7)
    
    plt.title("Expected Coffee Flavor Profile", size=14, color='#3e2723', weight='bold', pad=20)
    plt.tight_layout()
    return fig

# Main Dashboard Layout
st.markdown('<div class="main-title">☕ BrewSense AI</div>', unsafe_allow_html=True)
st.markdown('<div class="subtitle">Personalized Machine Learning Coffee Experience Intelligence</div>', unsafe_allow_html=True)

# Cache the model loading so it only initializes once
@st.cache_resource(show_spinner="Loading neural network models...")
def load_barista():
    try:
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
                    <li><strong>Water Temperature:</strong> {brew['Water Temperature']}°C</li>
                    <li><strong>Processing Method:</strong> {brew['Processing Method']}</li>
                </ul>
            </div>
            """, unsafe_allow_html=True)
            
        with col2:
            st.subheader("Flavor Profile Analysis")
            # Generate and display Matplotlib polar radar chart
            flavors = res["expected_flavors"]
            fig = generate_streamlit_radar(
                categories=list(flavors.keys()),
                scores=list(flavors.values())
            )
            st.pyplot(fig)
else:
    st.info("Please train the neural networks before running the application.")
