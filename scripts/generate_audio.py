#!/usr/bin/env python3
"""
Generate Bangla Audio Clips for Bari Jao (Journey Tracker) TV Web Dashboard.
Uses Google TTS (100% free, no API key required).
Clips can later be replaced with custom recordings or AI voice models.
"""

import os
import urllib.request
import urllib.parse
import time
import math
import struct

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "tv-web", "audio")
os.makedirs(OUTPUT_DIR, exist_ok=True)

AUDIO_ITEMS = [
    # Fixed Stems & Suffixes
    ("prefix_location", "রিদের বর্তমান অবস্থান"),
    ("prefix_speed", "বাসের বর্তমান গতি"),
    ("suffix_kmh", "কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_stuck_jam", "বাসটি এখন জ্যামে আটকে আছে"),
    ("prefix_next_stop", "পরবর্তী স্থান"),
    ("prefix_eta_duration", "পৌঁছাতে লাগতে পারে প্রায়"),
    ("prefix_eta_clock", "পৌঁছানোর সম্ভাব্য সময়"),
    ("suffix_minute", "মিনিট"),
    ("special_gaital", "রিদ গাইটাল বাসস্ট্যান্ডে পৌঁছেছে। এখন রিকশায় বাসার উদ্দেশ্যে রওনা হয়েছে।"),
    ("special_final_50m", "রিদ বাসার খুব কাছে পৌঁছেছে, দরজা খোলার প্রস্তুতি নিন, ধন্যবাদ!"),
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
    ("hour_6", "ছয়টা"),
    ("hour_7", "সাতটা"),
    ("hour_8", "আটটা"),
    ("hour_9", "নয়টা"),
    ("hour_10", "দশটা"),
    ("hour_11", "এগারোটা"),
    ("hour_12", "বারোটা"),
]

def generate_chime_wav(filepath):
    """Generate a clean two-tone alert chime (WAV) without needing external audio."""
    sample_rate = 44100
    duration = 0.8
    num_samples = int(sample_rate * duration)
    # Chord frequencies: C5 (523.25 Hz) then G5 (783.99 Hz)
    tones = [(523.25, 0.0, 0.4), (783.99, 0.3, 0.5)]
    
    samples = []
    for i in range(num_samples):
        t = i / sample_rate
        val = 0.0
        for freq, start, dur in tones:
            if start <= t < start + dur:
                local_t = t - start
                envelope = math.exp(-local_t * 5)
                val += math.sin(2 * math.pi * freq * local_t) * envelope * 0.4
        val = max(-1.0, min(1.0, val))
        samples.append(int(val * 32767))
        
    with open(filepath, 'wb') as f:
        # RIFF header
        byte_count = num_samples * 2
        f.write(b'RIFF')
        f.write(struct.pack('<I', 36 + byte_count))
        f.write(b'WAVE')
        f.write(b'fmt ')
        f.write(struct.pack('<I', 16)) # Subchunk1Size
        f.write(struct.pack('<H', 1))  # PCM
        f.write(struct.pack('<H', 1))  # Mono
        f.write(struct.pack('<I', sample_rate))
        f.write(struct.pack('<I', sample_rate * 2)) # ByteRate
        f.write(struct.pack('<H', 2))  # BlockAlign
        f.write(struct.pack('<H', 16)) # BitsPerSample
        f.write(b'data')
        f.write(struct.pack('<I', byte_count))
        for s in samples:
            f.write(struct.pack('<h', s))
    print(f"✓ Created chime: {filepath}")

def download_tts(file_id, bangla_text):
    target_path = os.path.join(OUTPUT_DIR, f"{file_id}.mp3")
    if os.path.exists(target_path) and os.path.getsize(target_path) > 1000:
        print(f"Skipping (already exists): {file_id}.mp3")
        return

    url = f"https://translate.google.com/translate_tts?ie=UTF-8&q={urllib.parse.quote(bangla_text)}&tl=bn&client=tw-ob"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Referer": "https://translate.google.com/"
        }
    )
    
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            content = resp.read()
            with open(target_path, "wb") as f:
                f.write(content)
        print(f"✓ Downloaded [{file_id}]: {bangla_text} ({len(content)} bytes)")
    except Exception as e:
        print(f"✗ Failed [{file_id}] '{bangla_text}': {e}")
    time.sleep(0.3)

def main():
    print(f"Generating {len(AUDIO_ITEMS)} audio clips into {OUTPUT_DIR}...")
    generate_chime_wav(os.path.join(OUTPUT_DIR, "prefix_intro_chime.wav"))
    for file_id, text in AUDIO_ITEMS:
        download_tts(file_id, text)
    print("\nAll audio clips ready in tv-web/audio/!")

if __name__ == "__main__":
    main()

