# ফায়ারবেস সেটআপ নির্দেশিকা (Firebase Realtime Database Setup)

এই সম্পূর্ণ প্রজেক্টটি চালাতে **ফায়ারবেসের ১০০% ফ্রি প্ল্যান (Spark Plan)** ব্যবহৃত হয়। এতে কোনো মাসিক বা ট্রানজ্যাকশন খরচ নেই।

---

### ধাপ ১: ফায়ারবেস প্রজেক্ট তৈরি (২ মিনিট)
1. ব্রাউজারে যান: [console.firebase.google.com](https://console.firebase.google.com/)
2. **"Add project"** (বা "প্রজেক্ট তৈরি করুন") এ ক্লিক করুন।
3. প্রজেক্টের নাম দিন (যেমন: `bari-jao-tracker`) এবং **Continue** চাপুন।
4. Google Analytics বন্ধ রেখে (বা চালু রেখে) **Create project** চাপুন।

---

### ধাপ ২: Realtime Database তৈরি
1. বাম পাশের মেন্যু থেকে **Build** ➔ **Realtime Database** এ যান।
2. **"Create Database"** বাটনে ক্লিক করুন।
3. লোকেশন নির্বাচন করুন (যেমন: `Singapore (asia-southeast1)` বা `United States`) এবং **Next** চাপুন।
4. নিরাপত্তা নিয়মের জন্য **"Start in test mode"** বেছে নিন এবং **Enable** চাপুন।

---

### ধাপ ৩: ডাটাবেস রুলস (Security Rules) সেট করুন
ডাটাবেসের **Rules** ট্যাবে গিয়ে নিচের কোডটি পেস্ট করে **Publish** দিন
(প্রজেক্টের [`database.rules.json`](./database.rules.json) ফাইলেও এটি আছে):
```json
{
  "rules": {
    "journey": {
      "bj_9c4ff93f92ea037e862cc66b259b0f04a4d0": {
        "current": {
          ".read": true,
          ".write": true
        }
      }
    }
  }
}
```
*(ডাটা এখন একটি গোপন টোকেন-পাথের নিচে থাকে, তাই পুরো `/journey` নোড খোলা থাকে না। এই টোকেনটি অবশ্যই `tv-web/config.js`-এর `journeyPath` এবং ফোন অ্যাপের `firebaseClient.ts`-এর সাথে মিলতে হবে। নিজের টোকেন বানাতে পারেন: `node -e "console.log('bj_'+require('crypto').randomBytes(18).toString('hex'))"`।)*

---

### ধাপ ৪: ডাটাবেস URL কপি করে অ্যাপে বসানো
আপনার Realtime Database-এর মূল পাতায় ডাটাবেসের URL দেখতে পাবেন (যেমন: `https://bari-jao-tracker-default-rtdb.asia-southeast1.firebasedatabase.app` বা `.firebaseio.com`)।

1. **টিভির পেজের জন্য**:
   [`tv-web/config.js`](./tv-web/config.js) ফাইলটি খুলুন এবং `firebaseDatabaseUrl` এ আপনার লিঙ্কটি পেস্ট করুন:
   ```javascript
   const BARI_CONFIG = {
     firebaseDatabaseUrl: 'https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app',
     journeyPath: 'journey/bj_9c4ff93f92ea037e862cc66b259b0f04a4d0/current',
     ...
   };
   ```

2. **ফোনের অ্যাপের জন্য**:
   ফোনের অ্যাপটি চালু করে উপরের ডান কোণায় থাকা **⚙️ (সেটিংস)** বাটনে ক্লিক করে একই URL পেস্ট করে **সংরক্ষণ করুন** চাপুন। অথবা প্রজেক্টের `.env` ফাইলে সেট করতে পারেন:
   ```env
   EXPO_PUBLIC_FIREBASE_DB_URL=https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app
   EXPO_PUBLIC_FIREBASE_JOURNEY_PATH=journey/bj_9c4ff93f92ea037e862cc66b259b0f04a4d0/current
   ```

ব্যস! এখন ফোন থেকে **"যাত্রা শুরু করুন"** চাপলে লাইভ লোকেশন টিভিতে রিয়েল-টাইমে আপডেট হতে থাকবে।

