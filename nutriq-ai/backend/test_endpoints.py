import requests
import random
import sys

import os
BASE_URL = os.environ.get("TEST_API_URL", "http://127.0.0.1:8001")

def test_flow():
    # 1. Register a new user
    email = f"test_{random.randint(1000, 9999)}@example.com"
    username = "testuser"
    password = "password123"
    
    print(f"--- Registering user {email} ---")
    res = requests.post(f"{BASE_URL}/auth/register", json={
        "email": email,
        "username": username,
        "password": password
    })
    print("Status:", res.status_code)
    if res.status_code != 200:
        print("Register failed:", res.text)
        sys.exit(1)
    
    reg_data = res.json()
    token = reg_data["access_token"]
    user = reg_data["user"]
    print("Registration successful. User:", user)
    
    # Check default limits are returned
    assert user["dietary_profile"] == "general"
    assert user["calorie_limit"] == 2000
    assert user["sodium_limit"] == 2300
    assert user["sugar_limit"] == 50

    # 2. Login
    print("\n--- Logging in ---")
    res = requests.post(f"{BASE_URL}/auth/login", json={
        "email": email,
        "password": password
    })
    print("Status:", res.status_code)
    if res.status_code != 200:
        print("Login failed:", res.text)
        sys.exit(1)
    login_data = res.json()
    token = login_data["access_token"]
    print("Login successful. Token:", token[:20] + "...")

    # 3. Get profile / auth/me
    print("\n--- Fetching profile (GET /auth/me) ---")
    res = requests.get(f"{BASE_URL}/auth/me", headers={
        "Authorization": f"Bearer {token}"
    })
    print("Status:", res.status_code)
    me_data = res.json()
    print("Profile / me data:", me_data)
    assert me_data["streak"] == 0

    # 4. Update profile (PUT /auth/profile)
    print("\n--- Updating profile (PUT /auth/profile) ---")
    res = requests.put(f"{BASE_URL}/auth/profile", headers={
        "Authorization": f"Bearer {token}"
    }, json={
        "dietary_profile": "diabetic",
        "calorie_limit": 1800,
        "sodium_limit": 2000,
        "sugar_limit": 40
    })
    print("Status:", res.status_code)
    update_data = res.json()
    print("Updated profile data:", update_data)
    assert update_data["user"]["dietary_profile"] == "diabetic"
    assert update_data["user"]["calorie_limit"] == 1800
    assert update_data["user"]["sodium_limit"] == 2000
    assert update_data["user"]["sugar_limit"] == 40

    # 5. Fetch profile again to verify persistence
    print("\n--- Verifying persistence (GET /auth/me) ---")
    res = requests.get(f"{BASE_URL}/auth/me", headers={
        "Authorization": f"Bearer {token}"
    })
    me_data_2 = res.json()
    print("Fetched profile again:", me_data_2)
    assert me_data_2["user"]["dietary_profile"] == "diabetic"
    assert me_data_2["user"]["calorie_limit"] == 1800

    # 6. Barcode Lookup (GET /barcode/{barcode})
    print("\n--- Barcode Lookup (GET /barcode/5449000000996) ---")
    res = requests.get(f"{BASE_URL}/barcode/5449000000996", headers={
        "Authorization": f"Bearer {token}"
    })
    print("Status:", res.status_code)
    barcode_data = res.json()
    print("Barcode filename:", barcode_data.get("filename"))
    print("Barcode health score:", barcode_data.get("health_score"))
    print("Barcode ML prediction:", barcode_data.get("ml_prediction"))
    print("Barcode Saved scan ID:", barcode_data.get("saved_scan_id"))
    assert barcode_data.get("saved_scan_id") is not None

    # 7. Verify scan history includes the barcode scan and check streak
    print("\n--- Checking History and Streak after scan ---")
    res = requests.get(f"{BASE_URL}/auth/me", headers={
        "Authorization": f"Bearer {token}"
    })
    me_data_3 = res.json()
    print("Me data after scan:", me_data_3)
    assert me_data_3["streak"] == 1

    # 8. Servings Log Tests
    print("\n--- Testing Logged Servings Endpoints ---")
    
    # POST /servings - log a serving
    print("Logging serving...")
    res = requests.post(f"{BASE_URL}/servings", headers={
        "Authorization": f"Bearer {token}"
    }, json={
        "name": "Test Snack Bar",
        "calories": 180,
        "sugar": 8.5,
        "sodium": 120
    })
    print("Status:", res.status_code)
    assert res.status_code == 200
    logged = res.json()
    assert logged["serving"]["name"] == "Test Snack Bar"
    serving_id = logged["serving"]["id"]
    print("Logged serving ID:", serving_id)
    
    # GET /servings - verify it was saved
    res = requests.get(f"{BASE_URL}/servings", headers={
        "Authorization": f"Bearer {token}"
    })
    assert res.status_code == 200
    data = res.json()
    print("Fetched servings:", data)
    assert data["total"] == 1
    assert data["servings"][0]["id"] == serving_id
    
    # DELETE /servings/{id} - delete the individual serving
    print(f"Deleting individual serving {serving_id}...")
    res = requests.delete(f"{BASE_URL}/servings/{serving_id}", headers={
        "Authorization": f"Bearer {token}"
    })
    assert res.status_code == 200
    
    # GET /servings - verify it was deleted
    res = requests.get(f"{BASE_URL}/servings", headers={
        "Authorization": f"Bearer {token}"
    })
    assert res.json()["total"] == 0
    
    # Log multiple and test bulk clear
    print("Logging multiple servings...")
    requests.post(f"{BASE_URL}/servings", headers={"Authorization": f"Bearer {token}"}, json={
        "name": "Apple", "calories": 95, "sugar": 19.0, "sodium": 2
    })
    requests.post(f"{BASE_URL}/servings", headers={"Authorization": f"Bearer {token}"}, json={
        "name": "Oatmeal", "calories": 150, "sugar": 1.0, "sodium": 0
    })
    res = requests.get(f"{BASE_URL}/servings", headers={"Authorization": f"Bearer {token}"})
    assert res.json()["total"] == 2
    
    # DELETE /servings - bulk clear
    print("Clearing all servings...")
    res = requests.delete(f"{BASE_URL}/servings", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    
    res = requests.get(f"{BASE_URL}/servings", headers={"Authorization": f"Bearer {token}"})
    assert res.json()["total"] == 0

    # 9. Google Login validation (should fail with invalid mock token)
    print("\n--- Testing Google Login with Invalid Token ---")
    res = requests.post(f"{BASE_URL}/auth/google", json={
        "token": "invalid_mock_token"
    })
    print("Status:", res.status_code)
    assert res.status_code in (400, 500)
    print("Response payload:", res.text)

    print("\nALL ENDPOINT TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_flow()
