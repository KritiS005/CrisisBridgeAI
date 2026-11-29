import re
import json
import base64
import logging
import httpx
from typing import Dict, Any, Tuple, Optional, List
from backend.app.config import settings

logger = logging.getLogger("crisisbridge.assistance_ai")

# ──────────────────────────────────────────────────────────────────────────────
# Multilingual Keyword Dictionaries for Disaster NLU
# ──────────────────────────────────────────────────────────────────────────────

HINDI_NUMBERS = {
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5,
    "छह": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
    "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14, "पंद्रह": 15,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10
}

CATEGORY_MAP = {
    "evacuation": "Evacuation & Rescue",
    "medical": "Medical Emergency",
    "shelter": "Shelter Placement",
    "food_water": "Food & Clean Water",
    "special_needs": "Elderly / Special Needs"
}

CATEGORY_PATTERNS = {
    "medical": [
        r"\b(medical|injury|injured|wound|bleeding|blood|ambulance|hospital|doctor|fracture|heart attack|stroke|unconscious|fainted|burns|patient|prescription|first aid|oxygen|asthma)\b",
        r"(चोट|घायल|खून|रक्त|अस्पताल|डॉक्टर|एम्बुलेंस|दवा|दवाई|बेहोश|दिल का दौरा|फ्रैक्चर|मरीज|मरीज़|सांस|ऑक्सीजन|इलाज)"
    ],
    "evacuation": [
        r"\b(evacuat|rescue|trapped|stranded|stuck|drown|rising water|floodwater|water entering|submerged|on the roof|terrace|flow|current|boat|life jacket|safely extract)\b",
        r"(बचाव|रेस्क्यू|फंसे|फंसा|फंसी|निकलना|सुरक्षित जगह|सुरक्षित स्थान|पानी घुस|डूब|पानी भर|छत पर|बाढ़|नाव|बहाव|डूबने)"
    ],
    "shelter": [
        r"\b(shelter|relief camp|homeless|house collapsed|roof blown|nowhere to stay|temporary accommodation|displaced|refuge)\b",
        r"(शरण|राहत शिविर|शिविर|कैम्प|बेघर|मकान ढह|घर गिर|रहने की जगह|आश्रय|छत उड़)"
    ],
    "food_water": [
        r"\b(food|clean water|drinking water|starv|hungry|ration|provisions|thirst|grocery|meal|dry ration)\b",
        r"(खाना|भोजन|पीने का पानी|साफ पानी|राशन|भूख|भूखे|प्यास|प्यासे|अन्न)"
    ],
    "special_needs": [
        r"\b(elderly|senior citizen|old age|wheelchair|disabilit|handicap|paraly|infant|baby|toddler|pregnant|pregnancy|dialysis|blind)\b",
        r"(बुजुर्ग|बूढ़े|बुढ़िया|वृद्ध|व्हीलचेयर|विकलांग|दिव्यांग|बच्चा|शिशु|नवजात|गर्भवती|गर्भावस्था|डायलिसिस)"
    ]
}

CRITICAL_PATTERNS = [
    r"\b(immediate danger|critical|dying|can't breathe|cannot breathe|severe bleeding|chest pain|drowning|water reaching neck|building about to collapse|fire spreading|unconscious)\b",
    r"(जान का खतरा|मर रहे|सांस नहीं आ रही|सांस रुक|डूब रहे|गले तक पानी|इमारत गिर रही|मकान गिरने वाला|बेहोश|तत्काल खतरा)"
]

HIGH_PATTERNS = [
    r"\b(urgent|water entering|rising fast|trapped|need rescue|elderly trapped|small children|food finished|no water left|injured)\b",
    r"(तुरंत|जल्दी|पानी बढ़ रहा|फंसे हुए|मदद चाहिए|छोटे बच्चे|राशन खत्म|चोट लगी|सुरक्षित स्थान)"
]

def detect_language(text: str) -> str:
    """Detect whether text is primarily Hindi (Devanagari), English, or mixed/Hinglish."""
    if not text:
        return "en"
    devanagari_count = len(re.findall(r'[\u0900-\u097F]', text))
    latin_count = len(re.findall(r'[a-zA-Z]', text))
    total_letters = devanagari_count + latin_count

    if total_letters == 0:
        return "en"
    
    dev_ratio = devanagari_count / total_letters
    lat_ratio = latin_count / total_letters

    if dev_ratio > 0.6:
        return "hi"
    elif lat_ratio > 0.6:
        # Check for Hinglish markers
        hinglish_words = {"ghar", "paani", "pani", "madad", "chahiye", "bachao", "hain", "hai", "hum", "humein", "mein", "aur", "log", "bache", "parivaar", "family", "karo", "raha"}
        words = set(re.findall(r'[a-zA-Z]+', text.lower()))
        if len(words.intersection(hinglish_words)) >= 2:
            return "mixed"
        return "en"
    else:
        return "mixed"

def deterministic_extract_assistance(text: str) -> Dict[str, Any]:
    """
    Guaranteed deterministic extraction for emergency situations.
    Zero hallucination rule: only extracts explicit data or clear classifications.
    Never invents names, numbers, or addresses.
    """
    clean_text = text.strip()
    detected_lang = detect_language(clean_text)
    lower = clean_text.lower()

    # 1. Determine Assistance Category
    cat_scores = {k: 0 for k in CATEGORY_PATTERNS}
    for cat, regex_list in CATEGORY_PATTERNS.items():
        for pat in regex_list:
            matches = re.findall(pat, lower, re.IGNORECASE)
            cat_scores[cat] += len(matches)

    # Sort categories by score
    sorted_cats = sorted(cat_scores.items(), key=lambda x: x[1], reverse=True)
    if sorted_cats[0][1] > 0:
        chosen_cat = sorted_cats[0][0]
        confidence = "high" if sorted_cats[0][1] >= 2 else "medium"
    else:
        # Default fallback is evacuation if water/flood or general danger is mentioned
        chosen_cat = "evacuation"
        confidence = "low"

    # 2. Extract Headcount (Number of People)
    headcount = None
    # Check numeric patterns: "4 people", "family of 5", "3 members", "4 लोग", "परिवार में 4"
    num_matches = re.search(r'\b(\d{1,2})\s*(people|persons?|members?|members? of family|adults?|kids?|children|लोग|सदस्य|व्यक्तियों|प्राणी)\b', lower)
    if num_matches:
        headcount = int(num_matches.group(1))
    else:
        # Check reverse phrasing: "family of 4", "परिवार में 4", "ग्रुप 4"
        rev_matches = re.search(r'\b(family of|group of|परिवार में|सदस्य)\s*(\d{1,2})\b', lower)
        if rev_matches:
            headcount = int(rev_matches.group(2))
        else:
            # Check spelled out numbers in Hindi / English
            for word, val in HINDI_NUMBERS.items():
                if re.search(rf'\b{word}\s*(people|persons?|members?|लोग|सदस्य)\b', lower):
                    headcount = val
                    break
                if re.search(rf'\b(family of|परिवार में)\s*{word}\b', lower):
                    headcount = val
                    break

    # 3. Urgency Level & Reason
    urgency_level = "High"
    urgency_reason = "Urgent response needed based on described emergency conditions."

    for pat in CRITICAL_PATTERNS:
        if re.search(pat, lower, re.IGNORECASE):
            urgency_level = "Critical"
            urgency_reason = "Critical immediate threat to life, health, or structural integrity detected."
            break
    
    if urgency_level != "Critical":
        for pat in HIGH_PATTERNS:
            if re.search(pat, lower, re.IGNORECASE):
                urgency_level = "High"
                urgency_reason = "Urgent assistance required due to active hazard entering or trapping occupants."
                break

    # 4. Extract Location Mention
    # Extract explicit landmark if citizen gave "at/near/in ...", "के पास", "में स्थित"
    location_description = None
    loc_match = re.search(r'\b(?:at|near|location|landmark|address|के पास|पर स्थित|गली|मोहल्ला|सेक्टर|वार्ड)\s*[:\-]?\s*([^.,\n]{5,50})', clean_text, re.IGNORECASE)
    if loc_match:
        cand = loc_match.group(1).strip()
        # Clean filler words
        cand = re.sub(r'^(is|are|we are|है|हैं)\s*', '', cand, flags=re.IGNORECASE).strip()
        if len(cand) >= 4 and not re.search(r'(help|madad|chahiye|people|लोग)', cand, re.IGNORECASE):
            location_description = cand

    # 5. Extract Phone Number
    contact_phone = None
    phone_match = re.search(r'(?:\+?91[\s\-]?)?[6-9]\d{4}[\s\-]?\d{5}\b', clean_text)
    if phone_match:
        contact_phone = phone_match.group(0).replace(" ", "").replace("-", "")

    # 6. Extract Special Needs
    special_needs = None
    special_matches = []
    if re.search(r'\b(elderly|senior|old|बुजुर्ग|बूढ़े)\b', lower):
        special_matches.append("Elderly individuals present")
    if re.search(r'\b(child|children|infant|baby|kid|बच्चे|बच्चा|शिशु)\b', lower):
        special_matches.append("Infant or young children present")
    if re.search(r'\b(pregnant|pregnancy|गर्भवती)\b', lower):
        special_matches.append("Pregnant woman requiring careful transport")
    if re.search(r'\b(wheelchair|mobility|disabilit|चलने में असमर्थ|विकलांग)\b', lower):
        special_matches.append("Limited mobility / wheelchair support needed")
    if re.search(r'\b(diabet|insulin|heart|asthma|medicine|दवा|ऑक्सीजन)\b', lower):
        special_matches.append("Medical prescription or emergency medical support needed")

    if special_matches:
        special_needs = "; ".join(special_matches)

    # 7. Immediate Dangers
    immediate_danger = []
    if re.search(r'(floodwater|water entering|पानी घुस|डूब|पानी भर)', lower):
        immediate_danger.append("Rising floodwater entering residential premises")
    if re.search(r'(trapped|stuck|stranded|फंसे)', lower):
        immediate_danger.append("Occupants trapped and unable to evacuate independently")
    if re.search(r'(bleed|wound|injury|heart|chest pain|चोट|घायल)', lower):
        immediate_danger.append("Active physical injury or acute medical condition")
    if re.search(r'(collapse|building|roof|दीवार|छत गिर|मकान ढह)', lower):
        immediate_danger.append("Structural damage or collapse hazard")

    # 8. Missing Information Identification
    missing_info = []
    if not location_description:
        missing_info.append("Exact location or visible landmark to guide rescue responders")
    if not headcount:
        missing_info.append("Confirmed headcount (number of people needing assistance)")
    if not contact_phone:
        missing_info.append("Contact phone number for response coordination")

    # 9. Clean situation summary (faithful to user's words)
    if detected_lang == "hi":
        summary = f"नागरिक द्वारा दी गई जानकारी: {clean_text[:250]}. {CATEGORY_MAP[chosen_cat]} सहायता आवश्यक है।"
    elif detected_lang == "mixed":
        summary = f"Citizen reported: {clean_text[:250]}. Requires immediate {CATEGORY_MAP[chosen_cat]} assistance."
    else:
        summary = f"Citizen reported: {clean_text[:250]}. Requesting {CATEGORY_MAP[chosen_cat]} assistance."

    return {
        "situation_summary": summary,
        "category": chosen_cat,
        "category_label": CATEGORY_MAP[chosen_cat],
        "category_confidence": confidence,
        "headcount": headcount,
        "urgency_level": urgency_level,
        "urgency_reason": urgency_reason,
        "location_description": location_description,
        "contact_phone": contact_phone,
        "special_notes": special_needs,
        "immediate_danger": immediate_danger,
        "missing_information": missing_info,
        "detected_language": detected_lang,
        "provider": "CrisisBridge Deterministic Emergency Engine"
    }

async def extract_assistance_with_ai(text: str, language_hint: str = "auto") -> Dict[str, Any]:
    """
    Main extraction pipeline:
    Tries OpenAI or Gemini if configured; falls back reliably to deterministic engine.
    """
    clean_text = text.strip()
    if not clean_text:
        return deterministic_extract_assistance(text)

    # ── 1. Try Gemini Generative AI ───────────────────────────────────────────
    if settings.GEMINI_API_KEY:
        try:
            prompt = f"""You are the Emergency Assistance AI for CrisisBridge AI.
Analyze the following citizen emergency message and extract structured information into JSON.
Support Hindi, English, and mixed Hindi-English (Hinglish) verbatim.

Do not invent, hallucinate, or guess any information that is not explicitly stated.
If an address, phone number, headcount, or medical condition is not mentioned, set that field to null.

Valid categories (choose exactly one):
- "evacuation" (Evacuation & Rescue)
- "medical" (Medical Emergency)
- "shelter" (Shelter Placement)
- "food_water" (Food & Clean Water)
- "special_needs" (Elderly / Special Needs)

Valid urgency_level (choose one based strictly on danger described):
- "Critical" (imminent threat to life or health)
- "High" (urgent situation requiring prompt response)
- "Medium" (needs assistance, non-life-threatening)

Citizen Message:
\"\"\"{clean_text}\"\"\"

Output strictly valid JSON with this exact schema:
{{
  "situation_summary": "string summary faithfully describing what happened without exaggerating",
  "category": "evacuation" | "medical" | "shelter" | "food_water" | "special_needs",
  "category_label": "string display label",
  "category_confidence": "high" | "medium" | "low",
  "headcount": integer or null,
  "urgency_level": "Critical" | "High" | "Medium",
  "urgency_reason": "string explanation based only on what the citizen said",
  "location_description": "string or null",
  "contact_phone": "string or null",
  "special_notes": "string or null (medical/mobility/elderly/child needs explicitly mentioned)",
  "immediate_danger": ["list of strings"],
  "missing_information": ["list of important items not provided, e.g. location, headcount, phone"],
  "detected_language": "hi" | "en" | "mixed"
}}
"""
            async with httpx.AsyncClient(timeout=15.0) as client:
                url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"gemini-1.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
                )
                payload = {
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "temperature": 0.1,
                        "response_mime_type": "application/json"
                    }
                }
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    raw_json = data["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(raw_json)
                    parsed["provider"] = "Google Gemini 1.5 Flash"
                    # Ensure category_label matches
                    if parsed.get("category") in CATEGORY_MAP:
                        parsed["category_label"] = CATEGORY_MAP[parsed["category"]]
                    logger.info("Successfully extracted assistance data using Gemini.")
                    return parsed
        except Exception as e:
            logger.warning(f"Gemini assistance extraction failed: {e}. Falling back to deterministic engine.")

    # ── 2. Try OpenAI ─────────────────────────────────────────────────────────
    if settings.OPENAI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                url = "https://api.openai.com/v1/chat/completions"
                headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
                system_prompt = (
                    "You are the CrisisBridge AI Emergency Assistance Parser. "
                    "Extract structured emergency assistance information from citizen messages in English, Hindi, or Hinglish. "
                    "Strictly output valid JSON matching the requested schema. Never invent or hallucinate missing details."
                )
                messages = [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Citizen Emergency Message:\n{clean_text}"}
                ]
                payload = {
                    "model": "gpt-4o-mini",
                    "messages": messages,
                    "response_format": {"type": "json_object"},
                    "temperature": 0.1
                }
                res = await client.post(url, headers=headers, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    parsed = json.loads(data["choices"][0]["message"]["content"])
                    parsed["provider"] = "OpenAI GPT-4o-mini"
                    if parsed.get("category") in CATEGORY_MAP:
                        parsed["category_label"] = CATEGORY_MAP[parsed["category"]]
                    logger.info("Successfully extracted assistance data using OpenAI.")
                    return parsed
        except Exception as e:
            logger.warning(f"OpenAI assistance extraction failed: {e}. Falling back to deterministic engine.")

    # ── 3. Deterministic NLU Fallback ─────────────────────────────────────────
    return deterministic_extract_assistance(clean_text)

async def transcribe_audio_file(file_bytes: bytes, content_type: str, filename: str) -> Dict[str, Any]:
    """
    Transcribes emergency voice audio using Gemini or OpenAI Whisper.
    Supports Hindi, English, and mixed Hindi-English speech.
    """
    if not file_bytes or len(file_bytes) < 100:
        return {
            "transcript": "",
            "detected_language": "en",
            "provider": "None",
            "success": False,
            "error": "Audio recording is empty or too short. Please speak clearly into the microphone."
        }

    # ── 1. Try Gemini Audio Understanding ─────────────────────────────────────
    if settings.GEMINI_API_KEY:
        try:
            b64_audio = base64.b64encode(file_bytes).decode("utf-8")
            # Map content type
            mime_type = content_type or "audio/webm"
            if "webm" in mime_type:
                mime_type = "audio/webm"
            elif "wav" in mime_type:
                mime_type = "audio/wav"
            elif "mp4" in mime_type or "m4a" in mime_type:
                mime_type = "audio/mp4"
            elif "ogg" in mime_type:
                mime_type = "audio/ogg"
            elif "mp3" in mime_type or "mpeg" in mime_type:
                mime_type = "audio/mp3"

            prompt = (
                "Please transcribe the spoken words in this emergency audio recording verbatim. "
                "The speaker may be speaking in Hindi, English, or code-mixed Hindi-English (Hinglish). "
                "Preserve all words, numbers, landmarks, and names exactly as spoken in their original script/spelling. "
                "Do NOT translate or summarize. Return only the transcription text, nothing else."
            )

            async with httpx.AsyncClient(timeout=25.0) as client:
                url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"gemini-1.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
                )
                payload = {
                    "contents": [{
                        "parts": [
                            {"text": prompt},
                            {
                                "inline_data": {
                                    "mime_type": mime_type,
                                    "data": b64_audio
                                }
                            }
                        ]
                    }],
                    "generationConfig": {"temperature": 0.0}
                }
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    transcript = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                    lang = detect_language(transcript)
                    logger.info("Successfully transcribed audio with Gemini.")
                    return {
                        "transcript": transcript,
                        "detected_language": lang,
                        "provider": "Gemini 1.5 Flash Audio",
                        "success": True,
                        "error": None
                    }
        except Exception as e:
            logger.warning(f"Gemini audio transcription failed: {e}")

    # ── 2. Try OpenAI Whisper ─────────────────────────────────────────────────
    if settings.OPENAI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                url = "https://api.openai.com/v1/audio/transcriptions"
                headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
                files = {"file": (filename or "recording.webm", file_bytes, content_type or "audio/webm")}
                data = {
                    "model": "whisper-1",
                    "prompt": "Emergency assistance request, Hindi, English, Bihar, flood, rescue, Patna, relief."
                }
                res = await client.post(url, headers=headers, files=files, data=data)
                if res.status_code == 200:
                    res_data = res.json()
                    transcript = res_data.get("text", "").strip()
                    lang = detect_language(transcript)
                    logger.info("Successfully transcribed audio with OpenAI Whisper.")
                    return {
                        "transcript": transcript,
                        "detected_language": lang,
                        "provider": "OpenAI Whisper",
                        "success": True,
                        "error": None
                    }
        except Exception as e:
            logger.warning(f"OpenAI Whisper transcription failed: {e}")

    # If neither key is configured or both calls failed
    return {
        "transcript": "",
        "detected_language": "en",
        "provider": "Unavailable",
        "success": False,
        "error": "Server transcription service requires GEMINI_API_KEY or OPENAI_API_KEY. You can speak using the browser speech recognizer or type your emergency description directly."
    }
