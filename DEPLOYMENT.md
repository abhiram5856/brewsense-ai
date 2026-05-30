# 🚀 BrewSense AI — Public Deployment Guide

This guide explains how to deploy the BrewSense AI coffee intelligence dashboard locally and to public cloud hosting platforms.

---

## 💻 1. Local Deployment

To run the application locally on your computer:

1. **Activate your environment**:
   ```powershell
   # Windows PowerShell
   .\.venv\Scripts\activate.ps1
   ```
2. **Execute Streamlit**:
   ```powershell
   streamlit run src/app.py
   ```
3. Open your browser and navigate to `http://localhost:8501`.

---

## ☁️ 2. Deploying to Streamlit Community Cloud

Streamlit Community Cloud is the easiest platform to deploy Streamlit apps for free directly from a GitHub repository.

### Step-by-Step Instructions:

1. **Push Code to GitHub**:
   - Create a public repository on GitHub (e.g., `brewsense-ai`).
   - Run commands to link and push your local repository:
     ```bash
     git remote add origin https://github.com/your-username/brewsense-ai.git
     git branch -M main
     git push -u origin main
     ```
   *Note: Ensure your trained models (`models/*.keras`) and preprocessing pipelines (`models/*.pkl`) are committed and pushed, as the app runs live predictions using these files.*

2. **Sign In to Streamlit Cloud**:
   - Go to [share.streamlit.io](https://share.streamlit.io/).
   - Click **Connect with GitHub** and log in.

3. **Deploy the App**:
   - Click **New app** in the top-right corner.
   - Select your repository (`your-username/brewsense-ai`).
   - Set **Branch** to `main`.
   - Set **Main file path** to `src/app.py`.
   - In **Advanced settings**, ensure Python version is set to 3.11 (Streamlit reads this from `runtime.txt`).
   - Click **Deploy!**

Your app will build and be live at a URL like `https://brewsense-ai.streamlit.app/`.

---

## 🤗 3. Deploying to Hugging Face Spaces

Hugging Face Spaces is another free, stable option for hosting machine learning applications.

### Step-by-Step Instructions:

1. **Create Space**:
   - Log in to your [Hugging Face](https://huggingface.co/) account.
   - Navigate to the **Spaces** page and click **Create new Space**.
   - Enter a **Space name** (e.g., `brewsense-ai`).
   - Select **Streamlit** as the SDK.
   - Choose **Public** visibility.
   - Click **Create Space**.

2. **Upload Code**:
   - Clone your Hugging Face Space repository locally (or use Hugging Face's web-based file uploader).
   - Push your project files to the Hugging Face git remote:
     ```bash
     git remote add hf https://huggingface.co/spaces/your-username/brewsense-ai
     git push -f hf main
     ```
   - Ensure the `.streamlit/config.toml`, `requirements.txt`, and `models/` directory are fully uploaded.

Hugging Face will automatically detect `requirements.txt`, build the container, and run the app. It will be live under your Space path.
