// Train-mode step building — a TypeScript port of the Go app's
// steps.go, rule for rule (the owner's calls of Dec 4, 2026 are
// quoted where the Go original quoted them).

import { Day, HistoryEntry } from "./model";
import { LoadFor, FormatPerSide } from "./plates";

export const StepRamp = "ramp";
export const StepWork = "work";
export const StepBike = "bike";

export const ColorGreen = "green";
export const ColorYellow = "yellow";
export const ColorOrange = "orange";
export const ColorBike = "bike";

// rampPercents are the ramp-step fractions of an exercise's
// work weight, in order.
const rampPercents = [0.4, 0.55, 0.7, 0.85];

// rampReps are the ramp steps' reps, set by the colour ladder:
// green ramps 10 reps, the yellow final ramp 8. Work sets keep
// the exercise's own prescribed reps.
const rampReps = ["10", "10", "10", "8"];

// rampRestSeconds is the rest after any ramp step: 30 seconds —
// a minute is too long between warm-up sets.
const rampRestSeconds = 30;

// workRestSeconds is the rest after any work set in train mode:
// a uniform 1 minute, replacing the per-exercise listed rests
// on the steps. (The plan still stores each exercise's listed
// rest; the step builder no longer uses it.)
const workRestSeconds = 60;

// overRepLimit reports whether an exercise's work sets run over
// 10 reps (the top of its reps range, or the number itself).
// Boundary: an exercise over 10 reps is LEFT ALONE — its steps
// keep the listed reps and rests, and the colour rep scheme +
// 30s/1min rests apply only at 10 or under.
export function overRepLimit(reps: string): boolean {
  let max = 0;
  for (const part of reps.split("-")) {
    const n = parseInt(part.trim(), 10);
    if (!Number.isNaN(n) && n > max) max = n;
  }
  return max > 10;
}

// workRestFor picks a work step's rest: the exercise's listed
// rest when it is over the rep limit (left alone), else the
// uniform train-mode minute.
function workRestFor(over: boolean, listed: number): number {
  return over ? listed : workRestSeconds;
}

export interface Step {
  exerciseIndex: number;
  exerciseId: string;
  exerciseName: string;
  exerciseKind: string;
  stepKind: string; // ramp | work | bike
  stepNumber: number; // 1-based within its kind
  stepTotal: number; // 4 for ramps, Sets for work, 1 for bike
  targetWeight: number;
  weight: number; // actual loadable total after plate math
  perSide?: number[];
  perSideText: string;
  reps: string;
  restSeconds: number;
  color: string;
  notes: string;
  photoURL: string;
  isLast: boolean;
}

// BuildSteps expands a training day into the full tap-by-tap
// step list for train mode. Every weighted exercise contributes
// four ramp steps (40/55/70/85% of its work weight) followed by
// its work sets. Colour ladder: ramps 1-3 green, ramp 4 yellow,
// all work sets orange. The bike finisher is a single step.
export function BuildSteps(day: Day): Step[] {
  const steps: Step[] = [];
  day.exercises.forEach((ex, ei) => {
    if (ex.kind === "bike") {
      steps.push({
        exerciseIndex: ei, exerciseId: ex.id, exerciseName: ex.name,
        exerciseKind: ex.kind, stepKind: StepBike, stepNumber: 1, stepTotal: 1,
        targetWeight: 0, weight: 0, perSideText: "",
        reps: ex.reps, restSeconds: ex.restSeconds, color: ColorBike,
        notes: ex.notes, photoURL: ex.photoURL, isLast: false,
      });
      return;
    }
    const over = overRepLimit(ex.reps);
    if (ex.weight > 0) {
      rampPercents.forEach((pct, i) => {
        const target = ex.weight * pct;
        const load = LoadFor(ex.kind, target);
        const step: Step = {
          exerciseIndex: ei, exerciseId: ex.id, exerciseName: ex.name,
          exerciseKind: ex.kind, stepKind: StepRamp, stepNumber: i + 1,
          stepTotal: rampPercents.length, targetWeight: target, weight: load.total,
          perSideText: FormatPerSide(ex.kind, load.perSide),
          reps: over ? ex.reps : rampReps[i],
          restSeconds: over ? ex.restSeconds : rampRestSeconds,
          color: i === rampPercents.length - 1 ? ColorYellow : ColorGreen,
          notes: ex.notes, photoURL: ex.photoURL, isLast: false,
        };
        if (load.perSide.length) step.perSide = load.perSide;
        steps.push(step);
      });
    }
    const load = LoadFor(ex.kind, ex.weight);
    for (let s = 0; s < ex.sets; s++) {
      const step: Step = {
        exerciseIndex: ei, exerciseId: ex.id, exerciseName: ex.name,
        exerciseKind: ex.kind, stepKind: StepWork, stepNumber: s + 1,
        stepTotal: ex.sets, targetWeight: ex.weight, weight: load.total,
        perSideText: FormatPerSide(ex.kind, load.perSide),
        reps: ex.reps, restSeconds: workRestFor(over, ex.restSeconds),
        color: ColorOrange, notes: ex.notes, photoURL: ex.photoURL, isLast: false,
      };
      if (load.perSide.length) step.perSide = load.perSide;
      steps.push(step);
    }
  });
  if (steps.length) steps[steps.length - 1].isLast = true;
  return steps;
}

// WorkEntries builds the history entries for a finished day:
// only the orange work sets, at the weight actually prescribed
// after plate math. The bike finisher is not logged.
export function WorkEntries(day: Day): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  for (const ex of day.exercises) {
    if (ex.kind === "bike" || ex.sets <= 0) continue;
    const load = LoadFor(ex.kind, ex.weight);
    entries.push({ exercise: ex.name, sets: ex.sets, reps: ex.reps, weight: load.total });
  }
  return entries;
}

// FormatRest renders a rest duration the way the button shows
// it: whole minutes as "2 min", anything else as m:ss.
export function FormatRest(seconds: number): string {
  if (seconds <= 0) return "";
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
