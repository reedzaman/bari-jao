#!/usr/bin/env python3
"""
Generate Studio HD Male Voice Bangla Audio Clips using OpenAI TTS (tts-1-hd, onyx).
Cost: ~$0.045 total.
"""

import os
import sys
import json
import urllib.request
import time

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "").strip()

# Allow passing key via CLI argument: python3 generate_audio_openai.py sk-...
if len(sys.argv) > 1 and sys.argv[1].startswith("sk-"):
    OPENAI_API_KEY = sys.argv[1].strip()

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "tv-web", "audio")
os.makedirs(OUTPUT_DIR, exist_ok=True)

VOICE = os.environ.get("OPENAI_VOICE", "onyx") # Onyx: deep warm male voice
MODEL = os.environ.get("OPENAI_MODEL", "tts-1-hd") # Studio HD quality

AUDIO_ITEMS = [
    # Fixed Stems & Suffixes
    ("prefix_location", "রিদের বর্তমান অবস্থান"),
    ("prefix_speed", "বাস এর বর্তমান গতি"),
    ("suffix_kmh", "কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_stuck_jam", "বাসটি এখন জ্যামে আটকে আছে"),
    ("prefix_next_stop", "পরবর্তী স্থান"),
    ("prefix_eta_duration", "পৌঁছাতে লাগতে পারে প্রায়"),
    ("prefix_eta_clock", "পৌঁছানোর সম্ভাব্য সময়"),
    ("suffix_minute", "মিনিট"),
    ("special_gaital", "রিদ গাইটাল বাসস্ট্যান্ডে পৌঁছেছে। এখন রিকশায় বাসার উদ্দেশ্যে রওনা হয়েছে।"),
    # Updated final message per user request:
    ("special_final_50m", "রিদ বাসার কাছাকাছি চলে এসেছে। অনুগ্রহ করে গেট খোলার প্রস্তুতি নিন। ধন্যবাদ।"),
    ("rikshaw_moving", "রিকশা বাসার দিকে এগোচ্ছে"),

    # Route Checkpoints (35 stops)
    ("stop_dhaka_airport", "ঢাকা বিমানবন্দর"),
    ("stop_uttora_ajompur", "উত্তরা আজমপুর"),
    ("stop_tongi_station_road", "টঙ্গী স্টেশন রোড"),
    ("stop_tongi_college_gate", "টঙ্গী কলেজ গেট"),
    ("stop_tongi_boro_bari", "টঙ্গী বড় বাড়ি"),
    ("stop_board_bazar", "বোর্ড বাজার"),
    ("stop_bhogra_bypass", "ভোগড়া বাইপাস"),
    ("stop_gazipur_chowrasta", "গাজীপুর চৌরাস্তা"),
    ("stop_shalna_mor", "শালনা মোড়"),
    ("stop_masterbari", "মাস্টারবাড়ি"),
    ("stop_rajendropur_chowrasta", "রাজেন্দ্রপুর চৌরাস্তা"),
    ("stop_rajendropur_cantonment", "রাজেন্দ্রপুর সেনানিবাস"),
    ("stop_shripur", "শ্রীপুর"),
    ("stop_capashia_petrol_pump", "কাপাসিয়া পেট্রোল পাম্প"),
    ("stop_capashia_bridge", "কাপাসিয়া ব্রিজ"),
    ("stop_miar_bazar", "মিয়ার বাজার"),
    ("stop_amraid_bazar", "আমরাইদ বাজার"),
    ("stop_ujoli_bazar", "উজলী বাজার"),
    ("stop_toke_bazar", "টোক বাজার"),
    ("stop_thanar_ghat", "থানার ঘাট"),
    ("stop_mirzapur", "মির্জাপুর"),
    ("stop_pakundia_bypass", "পাকুন্দিয়া বাইপাস"),
    ("stop_kodalia_chowrastha", "কোদালিয়া চৌরাস্তা"),
    ("stop_binnati_chowrastha", "বিন্নাতি চৌরাস্তা"),
    ("stop_jailkhanar_mor", "জেলখানার মোড়"),
    ("stop_bailey_bridge", "বেইলি ব্রিজ"),
    ("stop_shogra_bissho_road", "শোগ্রা বিশ্বরোড"),
    ("stop_borpul", "বরপুল"),
    ("stop_gaital_bus_stand", "গাইটাল বাসস্ট্যান্ড"),
    ("stop_farmer_mor", "ফার্মের মোড়"),
    ("stop_bot_tola", "বটতলা"),
    ("stop_pagla_moshjid", "পাগলা মসজিদ"),
    ("stop_shikkhok_polli", "শিক্ষক পল্লী"),
    ("stop_baitul_mamur_jame_moshjid", "বায়তুল মামুর জামে মসজিদ"),
    ("stop_basha_theke_50m", "বাসা থেকে পঞ্চাশ মিটার"),

    # Numbers (for speed & minutes)
    ("num_5", "পাঁচ"),
    ("num_10", "দশ"),
    ("num_15", "পনেরো"),
    ("num_20", "বিশ"),
    ("num_25", "পঁচিশ"),
    ("num_30", "ত্রিশ"),
    ("num_35", "পঁয়ত্রিশ"),
    ("num_40", "চল্লিশ"),
    ("num_45", "পঁয়তাল্লিশ"),
    ("num_50", "পঞ্চাশ"),
    ("num_55", "পঞ্চান্ন"),
    ("num_60", "ষাট"),
    ("num_70", "সত্তর"),
    ("num_80", "আশি"),

    # Hours (for target arrival time)
    ("hour_4", "চারটা"),
    ("hour_5", "পাঁচটা"),
    ("hour_6", "Choy টা"),
    ("hour_7", "সাতটা"),
    ("hour_8", "আটটা"),
    ("hour_9", "নয়টা"),
    ("hour_10", "দশটা"),
    ("hour_11", "এগারোটা"),
    ("hour_12", "বারোটা"),
]

def generate_openai_audio(file_id, text, api_key):
    target_path = os.path.join(OUTPUT_DIR, f"{file_id}.mp3")
    url = "https://api.openai.com/v1/audio/speech"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": MODEL,
        "input": text,
        "voice": VOICE,
        "response_format": "mp3"
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            audio_bytes = resp.read()
            with open(target_path, "wb") as f:
                f.write(audio_bytes)
            print(f"✓ [{file_id}] '{text}' ({len(audio_bytes)} bytes)")
    except Exception as e:
        print(f"✗ Error on [{file_id}] '{text}': {e}")
        return False
    time.sleep(0.1)
    return True

def main():
    if not OPENAI_API_KEY:
        print("ERROR: Missing OpenAI API key.")
        print("Usage: python3 scripts/generate_audio_openai.py sk-...")
        print("Or set: export OPENAI_API_KEY='sk-...'")
        sys.exit(1)

    print(f"=== Generating {len(AUDIO_ITEMS)} Bengali Audio Clips with OpenAI TTS ===")
    print(f"Model: {MODEL} | Voice: {VOICE} (Male Baritone)")
    print(f"Target Directory: {OUTPUT_DIR}\n")

    total_chars = sum(len(text) for _, text in AUDIO_ITEMS)
    est_cost = (total_chars / 1000) * (0.030 if MODEL == "tts-1-hd" else 0.015)
    print(f"Total Characters: {total_chars} | Estimated Cost: ${est_cost:.4f} USD (~{est_cost * 122:.2f} BDT)\n")

    success_count = 0
    for file_id, text in AUDIO_ITEMS:
        if generate_openai_audio(file_id, text, OPENAI_API_KEY):
            success_count += 1

    print(f"\nDone! Successfully generated {success_count}/{len(AUDIO_ITEMS)} clips.")

if __name__ == "__main__":
    main()

