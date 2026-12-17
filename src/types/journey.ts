export interface AudioSettings {
  /** Master switch: whether the TV plays voice announcements. */
  enabled: boolean;
  /** Play intro chime before announcements. */
  playChime: boolean;
  /** Speak current checkpoint location. */
  announceLocation: boolean;
  /** Speak bus speed or slow-moving status. */
  announceSpeed: boolean;
  /** Speak next checkpoint name. */
  announceNextStop: boolean;
  /** Speak estimated minutes to next checkpoint. */
  announceEta: boolean;
  /** Speak special alerts (Gaital transit switch & final 50m arrival). */
  announceSpecialAlerts: boolean;
  /** Periodic announcement interval in minutes (0 = periodic announcements off). */
  intervalMinutes: number;
}

export interface JourneyPayload {
  timestamp: number;
  lat: number;
  lng: number;
  speed: number; // km/h
  heading?: number;
  accuracy?: number;
  batteryLevel?: number;
  isTracking: boolean;
  currentStopId: string;
  currentStopName: string;
  nextStopId: string;
  nextStopName: string;
  estimatedMinutesToNext: number | null;
  mode: 'bus' | 'transit_switch' | 'rickshaw' | 'arrival';
  /** Configurable "major" checkpoints that force an announcement on the TV. */
  majorStopIds?: string[];
  /** Location push interval configured in the app (seconds). */
  pushIntervalSec?: number;
  /** Dynamic TV audio configuration synced from the app. */
  audioConfig?: AudioSettings;
  /** Timestamp of the last settings sync. */
  settingsUpdatedAt?: number;
  /** Timestamp of the last manual announcement trigger (TV watches for changes). */
  announceAt?: number;
  /** Active shortcut route id when traveler takes a rickshaw shortcut. */
  shortcutId?: string;
  /** Optional full-sentence audio clip id (without .mp3) for the active shortcut point. */
  shortcutAudioId?: string;
  /** Optional shortcut checkpoint id (e.g. shortcut_bailey_p1, shortcut_shogra_jamtola, gorosthan_er_mor). */
  shortcutPointId?: string;
}

export interface TrackerState {
  isTracking: boolean;
  lastUpdate: Date | null;
  currentPayload: JourneyPayload | null;
  error: string | null;
}

