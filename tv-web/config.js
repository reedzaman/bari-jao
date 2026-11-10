// TV Web Dashboard Configuration
// Paste your Firebase Realtime Database URL below.
// Example: "https://your-project-default-rtdb.firebaseio.com"
const BARI_CONFIG = {
  // If left empty or null, the dashboard can run in offline/simulation mode
  firebaseDatabaseUrl: '', 
  
  // Announcement intervals (in milliseconds)
  busAnnouncementIntervalMs: 15 * 60 * 1000,    // 15 minutes during bus trip
  rickshawAnnouncementIntervalMs: 2 * 60 * 1000, // 2 minutes (or every stop) in town
  
  // Data polling intervals
  busPollIntervalMs: 60 * 1000,                  // 60 seconds
  rickshawPollIntervalMs: 12 * 1000,             // 12 seconds in Kishoreganj town
};

if (typeof window !== 'undefined') {
  window.BARI_CONFIG = BARI_CONFIG;
}

