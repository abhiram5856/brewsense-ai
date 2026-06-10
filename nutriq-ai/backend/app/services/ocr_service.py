import easyocr

reader = easyocr.Reader(['en'], gpu=True)

def extract_text_from_image(image_path: str):
    results = reader.readtext(image_path)

    extracted_text = []

    for result in results:
        text = result[1]
        confidence = result[2]

        extracted_text.append({
            "text": text,
            "confidence": round(confidence, 2)
        })

    return extracted_text