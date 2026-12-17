#!/usr/bin/env python3
"""
Generate Simplified, Complete-Phrase Audio Clips with Microsoft Edge TTS (bn-BD-PradeepNeural).
No micro-splitting: Speed and ETA are generated as full, natural sentences.
Target clock phrase is completely removed.
"""

import os
import asyncio
import edge_tts
import time

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "tv-web", "audio")
os.makedirs(OUTPUT_DIR, exist_ok=True)

VOICE = "bn-BD-PradeepNeural"

AUDIO_ITEMS = [
    # Fixed Stems
    ("prefix_intro_chime", None), # keep existing wav
    ("prefix_location", "রিদের বর্তমান অবস্থান"),
    ("prefix_next_stop", "পরবর্তী স্থান"),
    ("speed_jam", "বাসটি ধীর গতিতে চলছে"),
    ("special_gaital", "রিদ গাইটাল বাসস্ট্যান্ডে পৌঁছেছে। এখন রিকশায় বাসার উদ্দেশ্যে রওনা হবে"),
    ("special_final_50m", "রিদ বাসার কাছাকাছি চলে এসেছে। অনুগ্রহ করে গেট খোলার প্রস্তুতি নিন। Dhonno bad"),
    ("rikshaw_moving", "রিকশা বাসার দিকে এগোচ্ছে"),
    ("shortcut_bailey_to_shikkhokpolli", "রিদ বেইলি ব্রিজ থেকে রিকশায় শিক্ষক পল্লীর দিকে এগোচ্ছে"),
    ("shortcut_shogra_jamtola", "রিদ শোগ্রা বিশ্বরোড থেকে রিকশায় জামতলা হয়ে শিক্ষক পল্লীর দিকে এগোচ্ছে"),
    ("stop_gorosthan_er_mor", "গোরস্থানের মোড়"),
    ("stop_jamtola", "জামতলা"),

    # Full Speed Sentences
    ("speed_5", "Bus এর বর্তমান গতি পাঁচ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_10", "Bus এর বর্তমান গতি দশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_15", "Bus এর বর্তমান গতি পনেরো কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_20", "Bus এর বর্তমান গতি বিশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_25", "Bus এর বর্তমান গতি পঁচিশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_30", "Bus এর বর্তমান গতি ত্রিশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_35", "Bus এর বর্তমান গতি পঁয়ত্রিশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_40", "Bus এর বর্তমান গতি চল্লিশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_45", "Bus এর বর্তমান গতি পঁয়তাল্লিশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_50", "Bus এর বর্তমান গতি পঞ্চাশ কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_55", "Bus এর বর্তমান গতি পঞ্চান্ন কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_60", "Bus এর বর্তমান গতি ষাট কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_70", "Bus এর বর্তমান গতি সত্তর কিলোমিটার প্রতি ঘণ্টা"),
    ("speed_80", "Bus এর বর্তমান গতি আশি কিলোমিটার প্রতি ঘণ্টা"),

    # Full ETA Sentences
    ("eta_5", "পৌঁছাতে সময় লাগতে পারে প্রায় পাঁচ মিনিট"),
    ("eta_10", "পৌঁছাতে সময় লাগতে পারে প্রায় দশ মিনিট"),
    ("eta_15", "পৌঁছাতে সময় লাগতে পারে প্রায় পনেরো মিনিট"),
    ("eta_20", "পৌঁছাতে সময় লাগতে পারে প্রায় বিশ মিনিট"),
    ("eta_25", "পৌঁছাতে সময় লাগতে পারে প্রায় পঁচিশ মিনিট"),
    ("eta_30", "পৌঁছাতে সময় লাগতে পারে প্রায় ত্রিশ মিনিট"),
    ("eta_35", "পৌঁছাতে সময় লাগতে পারে প্রায় পঁয়ত্রিশ মিনিট"),
    ("eta_40", "পৌঁছাতে সময় লাগতে পারে প্রায় চল্লিশ মিনিট"),
    ("eta_45", "পৌঁছাতে সময় লাগতে পারে প্রায় পঁয়তাল্লিশ মিনিট"),
    ("eta_50", "পৌঁছাতে সময় লাগতে পারে প্রায় পঞ্চাশ মিনিট"),
    ("eta_55", "পৌঁছাতে সময় লাগতে পারে প্রায় পঞ্চান্ন মিনিট"),
    ("eta_60", "পৌঁছাতে সময় লাগতে পারে প্রায় ষাইট মিনিট"),

    # 35 Checkpoint Names
    ("stop_dhaka_airport", "ঢাকা বিমানবন্দর"),
    ("stop_uttora_ajompur", "উত্তরা আজমপুর"),
    ("stop_tongi_station_road", "টঙ্গী স্টেশন রোড"),
    ("stop_tongi_college_gate", "টঙ্গী কলেজ গেট"),
    ("stop_tongi_boro_bari", "টঙ্গী বড় বাড়ি"),
    ("stop_board_bazar", "বোর্ড বাজার"),
    ("stop_bhogra_bypass", "ভোগরা বাইপাস"),
    ("stop_gazipur_chowrasta", "গাজীপুর চৌরাস্তা"),
    ("stop_shalna_mor", "শালনা মোর"),
    ("stop_masterbari", "মাস্টারবারি"),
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
    ("stop_binnati_chowrastha", "বিন্নাটি চৌরাস্তা"),
    ("stop_jailkhanar_mor", "জেলখানার মোর"),
    ("stop_bailey_bridge", "বেইলি ব্রিজ"),
    ("stop_shogra_bissho_road", "শোগ্রা বিশ্বরোড"),
    ("stop_borpul", "বরপুল মোর"),
    ("stop_gaital_bus_stand", "গাইটাল বাসস্ট্যান্ড"),
    ("stop_farmer_mor", "ফার্মের মোড়"),
    ("stop_bot_tola", "বট তলা"),
    ("stop_pagla_moshjid", "পাগলা মসজিদ"),
    ("stop_shikkhok_polli", "শিক্ষক পল্লী"),
    ("stop_baitul_mamur_jame_moshjid", "বায়তুল মামুর জামে মসজিদ"),
    ("stop_basha_theke_50m", "বাসা থেকে পঞ্চাশ মিটার"),
]

async def generate_clip(file_id, text, max_retries=4):
    if not text:
        return True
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
    items_to_generate = [(fid, txt) for fid, txt in AUDIO_ITEMS if txt]
    print(f"Generating {len(items_to_generate)} Complete-Phrase Clips with {VOICE}...")
    success = 0
    for fid, txt in items_to_generate:
        if await generate_clip(fid, txt):
            success += 1
        await asyncio.sleep(0.3)
    print(f"\nAll Done! {success}/{len(items_to_generate)} clips generated.")

if __name__ == "__main__":
    asyncio.run(main())

