// codeRecorder.ts
// Records user coding sessions for replay functionality

import { getActiveProfileId } from "./storage";

const STORAGE_KEY_PREFIX = "soroban_quest_replays_";
export const MAX_EVENTS = 200;
export const MAX_STORAGE_SIZE = 500 * 1024; // 500KB
export const DEBOUNCE_DELAY = 2000; // 2 seconds

export interface RecordedEvent {
  timestamp: number;
  type: "edit" | "run" | "hint" | "reset";
  content: string | number;
}

export interface RecordingData {
  events: RecordedEvent[];
  missionId: string;
  profileId?: string;
  recordedAt: number;
  duration: number;
}

function resolveProfileId(profileId?: string): string {
  if (profileId) return profileId;
  try {
    return getActiveProfileId() || "player-1";
  } catch {
    return "player-1";
  }
}

function getByteSize(value: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).length;
  }
  return value.length;
}

function extractCodeFromEvent(event: RecordedEvent): string | null {
  if (event.type === "edit" && typeof event.content === "string") {
    return event.content;
  }
  if (
    event.type === "reset" &&
    typeof event.content === "string" &&
    event.content !== ""
  ) {
    return event.content;
  }
  return null;
}

function trimEventsWithValidStart(
  events: RecordedEvent[],
  keepCount: number,
  initialBaseline: string
): { events: RecordedEvent[]; baseline: string } {
  if (keepCount <= 0 || events.length === 0) {
    return { events: [], baseline: initialBaseline };
  }

  if (events.length <= keepCount) {
    const first = events[0];
    if (first.type === "edit" && typeof first.content === "string") {
      return { events: events.slice(), baseline: initialBaseline };
    }
    const kept = events.length === keepCount ? events.slice(1) : events.slice();
    let baseline = initialBaseline;
    if (events.length === keepCount && first) {
      const code = extractCodeFromEvent(first);
      if (code !== null) baseline = code;
    }
    const baselineEvent: RecordedEvent = {
      timestamp: kept[0]?.timestamp ?? first.timestamp,
      type: "edit",
      content: baseline,
    };
    return { events: [baselineEvent, ...kept], baseline };
  }

  const dropCount = events.length - keepCount;
  const dropped = events.slice(0, dropCount);
  const kept = events.slice(dropCount);

  let codeAtBoundary = initialBaseline;
  for (const ev of dropped) {
    const code = extractCodeFromEvent(ev);
    if (code !== null) {
      codeAtBoundary = code;
    }
  }

  const firstKept = kept[0];
  if (firstKept && firstKept.type === "edit" && typeof firstKept.content === "string") {
    return { events: kept, baseline: codeAtBoundary };
  }

  if (firstKept) {
    const code = extractCodeFromEvent(firstKept);
    if (code !== null) {
      codeAtBoundary = code;
    }
  }

  const tail = kept.slice(1);
  const baselineEvent: RecordedEvent = {
    timestamp: tail[0]?.timestamp ?? firstKept?.timestamp ?? 0,
    type: "edit",
    content: codeAtBoundary,
  };

  return {
    events: [baselineEvent, ...tail],
    baseline: codeAtBoundary,
  };
}

function buildRecordingPayload(
  events: RecordedEvent[],
  missionId: string,
  profileId: string,
  recordedAt: number,
  rawDuration: number,
  wasTrimmed: boolean
): RecordingData {
  if (events.length === 0) {
    return { events: [], missionId, profileId, recordedAt, duration: 0 };
  }

  const baseTs = wasTrimmed ? events[0].timestamp : 0;
  const normalizedEvents =
    baseTs > 0
      ? events.map((ev) => ({
          ...ev,
          timestamp: Math.max(0, ev.timestamp - baseTs),
        }))
      : events;

  const lastTs = normalizedEvents[normalizedEvents.length - 1]?.timestamp || 0;
  const duration = wasTrimmed ? lastTs : Math.max(rawDuration, lastTs);

  return {
    events: normalizedEvents,
    missionId,
    profileId,
    recordedAt,
    duration,
  };
}

class CodeRecorder {
  missionId: string;
  profileId: string;
  storageKey: string;
  events: RecordedEvent[];
  startTime: number;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  lastCodeState: string;
  pendingCode: string | null;
  baselineCode: string;
  hasTrimmedEvents: boolean;
  isRecording: boolean;
  wasCancelled: boolean;
  hasCompleted: boolean;

  constructor(missionId: string, profileId?: string) {
    this.missionId = missionId;
    this.profileId = resolveProfileId(profileId);
    this.storageKey = CodeRecorder.getStorageKey(missionId, this.profileId);
    this.events = [];
    this.startTime = Date.now();
    this.debounceTimer = null;
    this.lastCodeState = "";
    this.pendingCode = null;
    this.baselineCode = "";
    this.hasTrimmedEvents = false;
    this.isRecording = false;
    this.wasCancelled = false;
    this.hasCompleted = false;
  }

  static getStorageKey(missionId: string, profileId?: string): string {
    const resolvedProfileId = resolveProfileId(profileId);
    return `${STORAGE_KEY_PREFIX}${resolvedProfileId}_${missionId}`;
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  // Flush any debounced code edit immediately so event ordering and final code are preserved
  flushPendingEdit(): void {
    this.clearDebounceTimer();
    if (!this.isRecording || this.pendingCode === null) return;

    const codeToCommit = this.pendingCode;
    this.pendingCode = null;

    if (codeToCommit !== this.lastCodeState) {
      this.addEvent("edit", codeToCommit);
      this.lastCodeState = codeToCommit;
    }
  }

  // Start recording a new session
  startRecording(initialCode = ""): void {
    this.clearDebounceTimer();
    this.events = [];
    this.startTime = Date.now();
    this.lastCodeState = initialCode;
    this.pendingCode = null;
    this.baselineCode = initialCode;
    this.hasTrimmedEvents = false;
    this.isRecording = true;
    this.wasCancelled = false;
    this.hasCompleted = false;

    // Add initial state event
    this.addEvent("edit", initialCode);
  }

  // Stop recording, flush any pending edit, and save to localStorage
  stopRecording(finalCode?: string): void {
    const completingCancelledRun =
      !this.isRecording && this.wasCancelled && !this.hasCompleted;
    if (!this.isRecording && !completingCancelledRun) return;

    if (this.isRecording) {
      this.flushPendingEdit();
    } else if (this.pendingCode !== null) {
      const codeToCommit = this.pendingCode;
      this.pendingCode = null;
      if (codeToCommit !== this.lastCodeState) {
        this.isRecording = true;
        this.addEvent("edit", codeToCommit);
        this.lastCodeState = codeToCommit;
      }
    }

    if (typeof finalCode === "string" && finalCode !== this.lastCodeState) {
      this.isRecording = true;
      this.addEvent("edit", finalCode);
      this.lastCodeState = finalCode;
    }

    this.isRecording = false;
    this.wasCancelled = false;
    this.hasCompleted = true;
    this.clearDebounceTimer();

    // Save to localStorage
    this.saveRecording();
  }

  // Abort the active session without overwriting any existing saved recording
  cancelRecording(): void {
    this.clearDebounceTimer();
    if (this.isRecording) {
      this.wasCancelled = true;
    }
    this.isRecording = false;
  }

  // Add an event to the recording
  addEvent(type: RecordedEvent["type"], content: string | number = ""): void {
    if (!this.isRecording) return;

    const event: RecordedEvent = {
      timestamp: Date.now() - this.startTime,
      type,
      content,
    };

    this.events.push(event);

    // Limit events to prevent storage issues while preserving a valid starting state
    if (this.events.length > MAX_EVENTS) {
      const trimmed = trimEventsWithValidStart(
        this.events,
        MAX_EVENTS,
        this.baselineCode
      );
      this.events = trimmed.events;
      this.baselineCode = trimmed.baseline;
      this.hasTrimmedEvents = true;
    }
  }

  // Record code edit (debounced)
  recordCodeEdit(newCode: string): void {
    if (!this.isRecording) return;

    if (newCode === this.lastCodeState) {
      this.clearDebounceTimer();
      this.pendingCode = null;
      return;
    }

    this.pendingCode = newCode;
    this.clearDebounceTimer();

    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.flushPendingEdit();
    }, DEBOUNCE_DELAY);
  }

  // Record immediate events (run tests, hint, reset)
  recordRunTests(currentCode?: string): void {
    if (!this.isRecording) return;
    this.flushPendingEdit();
    if (typeof currentCode === "string" && currentCode !== this.lastCodeState) {
      this.addEvent("edit", currentCode);
      this.lastCodeState = currentCode;
    }
    this.addEvent("run");
  }

  recordHint(hintIndex: number): void {
    if (!this.isRecording) return;
    this.flushPendingEdit();
    this.addEvent("hint", hintIndex);
  }

  recordReset(resetCode?: string): void {
    if (!this.isRecording) return;
    this.flushPendingEdit();
    if (typeof resetCode === "string") {
      this.addEvent("reset", resetCode);
      this.lastCodeState = resetCode;
    } else {
      this.addEvent("reset");
    }
  }

  // Save recording to localStorage, strictly enforcing MAX_STORAGE_SIZE
  saveRecording(): void {
    try {
      const recordedAt = Date.now();
      const rawDuration = recordedAt - this.startTime;

      let payload = buildRecordingPayload(
        this.events,
        this.missionId,
        this.profileId,
        recordedAt,
        rawDuration,
        this.hasTrimmedEvents
      );
      let serialized = JSON.stringify(payload);

      if (getByteSize(serialized) > MAX_STORAGE_SIZE && this.events.length > 0) {
        let low = 1;
        let high = this.events.length - 1;
        let bestSerialized: string | null = null;

        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          const trimmed = trimEventsWithValidStart(
            this.events,
            mid,
            this.baselineCode
          );
          const candidatePayload = buildRecordingPayload(
            trimmed.events,
            this.missionId,
            this.profileId,
            recordedAt,
            rawDuration,
            true
          );
          const candidateSerialized = JSON.stringify(candidatePayload);

          if (getByteSize(candidateSerialized) <= MAX_STORAGE_SIZE) {
            bestSerialized = candidateSerialized;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        if (bestSerialized !== null) {
          serialized = bestSerialized;
        } else {
          // Even a single event exceeded MAX_STORAGE_SIZE; truncate its content to fit
          const single = trimEventsWithValidStart(
            this.events,
            1,
            this.baselineCode
          );
          const singleEvent = single.events[0] ?? {
            timestamp: 0,
            type: "edit",
            content: this.lastCodeState,
          };
          const fullText =
            typeof singleEvent.content === "string"
              ? singleEvent.content
              : String(singleEvent.content);

          let charLow = 0;
          let charHigh = fullText.length;
          let bestTruncated = JSON.stringify(
            buildRecordingPayload(
              [{ ...singleEvent, timestamp: 0, content: "" }],
              this.missionId,
              this.profileId,
              recordedAt,
              0,
              true
            )
          );

          while (charLow <= charHigh) {
            const charMid = Math.floor((charLow + charHigh) / 2);
            const candidate = JSON.stringify(
              buildRecordingPayload(
                [{ ...singleEvent, timestamp: 0, content: fullText.slice(0, charMid) }],
                this.missionId,
                this.profileId,
                recordedAt,
                0,
                true
              )
            );
            if (getByteSize(candidate) <= MAX_STORAGE_SIZE) {
              bestTruncated = candidate;
              charLow = charMid + 1;
            } else {
              charHigh = charMid - 1;
            }
          }

          serialized = bestTruncated;
        }
      }

      localStorage.setItem(this.storageKey, serialized);
    } catch (error) {
      // Keep any previously saved replay intact if writing the new one fails
      console.warn("Failed to save recording:", error);
    }
  }

  // Load recording from localStorage
  static loadRecording(missionId: string, profileId?: string): RecordingData | null {
    try {
      const resolvedProfileId = resolveProfileId(profileId);
      const storageKey = CodeRecorder.getStorageKey(missionId, resolvedProfileId);
      let data = localStorage.getItem(storageKey);
      if (data === null && !profileId && resolvedProfileId === "player-1") {
        data = localStorage.getItem(`${STORAGE_KEY_PREFIX}${missionId}`);
      }
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.warn("Failed to load recording:", error);
      return null;
    }
  }

  // Check if a recording exists for a mission
  static hasRecording(missionId: string, profileId?: string): boolean {
    const resolvedProfileId = resolveProfileId(profileId);
    const storageKey = CodeRecorder.getStorageKey(missionId, resolvedProfileId);
    if (localStorage.getItem(storageKey) !== null) return true;
    if (!profileId && resolvedProfileId === "player-1") {
      return localStorage.getItem(`${STORAGE_KEY_PREFIX}${missionId}`) !== null;
    }
    return false;
  }

  // Delete a recording
  static deleteRecording(missionId: string, profileId?: string): void {
    const resolvedProfileId = resolveProfileId(profileId);
    const storageKey = CodeRecorder.getStorageKey(missionId, resolvedProfileId);
    localStorage.removeItem(storageKey);
    if (!profileId && resolvedProfileId === "player-1") {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}${missionId}`);
    }
  }

  // Clear recordings (for a specific profile if provided, or all profiles otherwise)
  static clearAllRecordings(profileId?: string): void {
    const prefix = profileId
      ? `${STORAGE_KEY_PREFIX}${profileId}_`
      : STORAGE_KEY_PREFIX;
    Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .forEach((key) => localStorage.removeItem(key));
  }

  // Get all recording mission IDs for the given (or active) profile
  static getAllRecordingKeys(profileId?: string): string[] {
    const resolvedProfileId = resolveProfileId(profileId);
    const prefix = `${STORAGE_KEY_PREFIX}${resolvedProfileId}_`;
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));
  }
}

export default CodeRecorder;
