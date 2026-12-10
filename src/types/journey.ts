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
  /** Timestamp of the last manual announcement trigger (TV watches for changes). */
  announceAt?: number;
}

export interface TrackerState {
  isTracking: boolean;
  lastUpdate: Date | null;
  currentPayload: JourneyPayload | null;
  error: string | null;
}

