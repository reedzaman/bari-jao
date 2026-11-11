#!/usr/bin/env python3
"""
Generate Authentic Bangladeshi Male Voice Audio Clips using Microsoft Edge TTS (bn-BD-PradeepNeural).
100% Free, Native Bangladeshi Accent.
"""

import os
import asyncio
import edge_tts
import time

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "tv-web", "audio")
os.makedirs(OUTPUT_DIR, exist_ok=True)

VOICE = "bn-BD-PradeepNeural" # Native Bangladeshi Male Voice

AUDIO_ITEMS = [
    # Fixed Stems & Suffixes
    ("prefix_location", "রিদের বর্তমান অবস্থান"),
    ("prefix_speed", "বাস এর বর্তমান গতি"),
    ("suffix_kmh", "কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_stuck_jam", "বাসটি এখন জ্যামে আটকে আছে"),
    ("prefix_next_stop", "পরবর্তী স্থান"),
    ("prefix_eta_duration", "পৌঁছাতে লাগতে পারে প্রায়"),
    ("prefix_eta_clock", "পরবর্তী স্থানে পৌঁছানোর সমভাব্বো সময়"),
    ("suffix_minute", "মিনিট"),
    ("special_gaital", "রিদ গাইটাল বাসস্ট্যান্ডে পৌঁছেছে। এখন রিকশায় বাসার উদ্দেশ্যে রওনা হবে"),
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
    ("stop_bhogra_bypass", "ভোগরা বাইপাস"),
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
    ("num_10", "দোশ"),
    ("num_15", "পনেরো"),
    ("num_20", "বিশ"),
    ("num_25", "পঁচিশ"),
    ("num_30", "ত্রিশ"),
    ("num_35", "পঁয়ত্রিশ"),
    ("num_40", "চল্লিশ"),
    ("num_45", "পঁয়তাল্লিশ"),
    ("num_50", "পঞ্চাশ"),
    ("num_55", "পঞ্চান্ন"),
    ("num_60", "ষাইট"),
    ("num_70", "সত্তর"),
    ("num_80", "আশি"),

    # Hours (for target arrival time)
    ("hour_4", "চারটা"),
    ("hour_5", "পাঁচটা"),
    ("hour_6", "ছয় টা"),
    ("hour_7", "সাতটা"),
    ("hour_8", "আটটা"),
    ("hour_9", "নয়টা"),
    ("hour_10", "দশটা"),
    ("hour_11", "এগারোটা"),
    ("hour_12", "বারোটা"),
]

async def generate_single_clip(file_id, text, max_retries=4):
    target_path = os.path.join(OUTPUT_DIR, f"{file_id}.mp3")
    
    for attempt in range(max_retries):
        try:
            comm = edge_tts.Communicate(text, VOICE)
            await comm.save(target_path)
            size = os.path.getsize(target_path)
            if size > 1000:
                print(f"✓ [{file_id}] '{text}' ({size} bytes)")
                return True
        except Exception as e:
            if attempt < max_retries - 1:
                await asyncio.sleep(1.2 * (attempt + 1))
            else:
                print(f"✗ Failed [{file_id}] '{text}': {e}")
    return False

async def main():
    print(f"=== Generating {len(AUDIO_ITEMS)} Clips with Microsoft Edge TTS ({VOICE}) ===")
    print(f"Target Directory: {OUTPUT_DIR}\n")

    success_count = 0
    for idx, (file_id, text) in enumerate(AUDIO_ITEMS):
        ok = await generate_single_clip(file_id, text)
        if ok:
            success_count += 1
        # brief pause between requests to prevent socket congestion
        await asyncio.sleep(0.3)

    print(f"\nDone! Successfully generated {success_count}/{len(AUDIO_ITEMS)} clips using {VOICE}.")

if __name__ == "__main__":
    asyncio.run(main())

