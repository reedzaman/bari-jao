/* eslint-disable no-var */
// TV Web Dashboard Configuration
// Paste your Firebase Realtime Database URL below.
// Example: "https://your-project-default-rtdb.firebaseio.com"
var BARI_CONFIG = {
  // If left empty or null, the dashboard can run in offline/simulation mode
  firebaseDatabaseUrl: 'https://bari-jao-default-rtdb.asia-southeast1.firebasedatabase.app',

  // Locked Realtime Database path (keep in sync with the phone app and rules).
  journeyPath: 'journey/bj_9c4ff93f92ea037e862cc66b259b0f04a4d0/current',
  
  // Announcement intervals (in milliseconds)
  busAnnouncementIntervalMs: 15 * 60 * 1000,    // 15 minutes during bus trip
  rickshawAnnouncementIntervalMs: 2 * 60 * 1000, // 2 minutes (or every stop) in town
  
  // Data polling intervals
  busPollIntervalMs: 30 * 1000,                  // 30 seconds live refresh
  rickshawPollIntervalMs: 12 * 1000,             // 12 seconds in Kishoreganj town
};

if (typeof window !== 'undefined') {
  window.BARI_CONFIG = BARI_CONFIG;
}

