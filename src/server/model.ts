// Data model — a TypeScript port of the workout app's model,
// mirroring the Workout Plan Space's shapes. All weights in lbs.

export const KindBarbell = "barbell";
export const KindMachine = "machine";
export const KindCable = "cable";
export const KindPlateMachine = "plate-machine";
export const KindBike = "bike";

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string; // free text: "5", "10-12", "12 min"
  weight: number;
  restSeconds: number;
  kind: string;
  notes: string;
  photoURL: string;
}

export interface Day {
  id: string;
  title: string;
  focus: string;
  exercises: Exercise[];
}

export interface HistoryEntry {
  exercise: string;
  sets: number;
  reps: string;
  weight: number;
}

export interface Session {
  id: string;
  date: string; // RFC 3339
  dayIndex: number;
  dayTitle: string;
  durationSeconds: number;
  entries: HistoryEntry[];
}

// Progress is a saved in-progress workout. It is written on every
// tap in train mode so a closed or crashed browser resumes on the
// exact step, with the timer still counting from startedAt.
export interface Progress {
  dayIndex: number;
  stepIndex: number;
  workSetsDone: Record<string, number>; // exercise ID -> work sets completed
  startedAt: number; // epoch seconds
}

// State is everything the app persists, in one JSON file.
export interface State {
  plan: Day[];
  history: Session[];
  progress: Progress | null;
}
