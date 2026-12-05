// The fallback seed plan — used only when neither a state
// file nor a carried seed-state.json exists. The values are
// the Workout Plan Space's own, read from the Space on
// Dec 4, 2026 (where the Space and the older Go seed
// differed — main-lift rests at 60, Lat Pulldown at 5 reps —
// the Space's numbers govern). All weights in lbs. Photo
// paths are local: the photos live on the box, in the data
// directory, so the copy never reaches out to a CDN.

import { Day } from "./model";

const isolationNotes = "Machine isolation — starting weight, adjust to your level";

export function SeedPlan(): Day[] {
  const bike = (id: string) => ({
    id, name: "Stationary Bike", photoURL: "/photos/bike.jpg",
    sets: 1, reps: "12 min", weight: 0, restSeconds: 0, kind: "bike",
    notes: "Finisher — easy spin",
  });
  return [
    {
      id: "day-1", title: "Day 1 — Push",
      focus: "Bench main lift · machine isolation · bike",
      exercises: [
        { id: "d1-bench", name: "Barbell Bench Press", photoURL: "/photos/bench.webp", sets: 5, reps: "5", weight: 95, restSeconds: 60, kind: "barbell",
          notes: "Main lift — 5x5 at your top weight, starting weight, adjust to your level" },
        { id: "d1-chest-press", name: "Machine Chest Press", photoURL: "/photos/chest-press.jpg", sets: 3, reps: "10-12", weight: 100, restSeconds: 60, kind: "machine", notes: isolationNotes },
        { id: "d1-pec-deck", name: "Pec Deck Fly", photoURL: "/photos/pec-deck.webp", sets: 2, reps: "12-15", weight: 90, restSeconds: 60, kind: "machine", notes: "Machine isolation — starting weight" },
        { id: "d1-pushdown", name: "Triceps Pushdown", photoURL: "/photos/pushdown.png", sets: 2, reps: "10-12", weight: 50, restSeconds: 60, kind: "machine", notes: "Machine isolation (cable) — starting weight" },
        bike("d1-bike"),
      ],
    },
    {
      id: "day-2", title: "Day 2 — Legs",
      focus: "Squat main lift · machine isolation",
      exercises: [
        { id: "d2-squat", name: "Back Squat", photoURL: "/photos/squat.webp", sets: 5, reps: "5", weight: 135, restSeconds: 60, kind: "barbell",
          notes: "Main lift — 5x5 at your top weight, starting weight, adjust to your level" },
        { id: "d2-leg-press", name: "Leg Press", photoURL: "/photos/leg-press.jpg", sets: 3, reps: "10-12", weight: 270, restSeconds: 90, kind: "plate-machine", notes: isolationNotes },
        { id: "d2-leg-extension", name: "Leg Extension", photoURL: "/photos/leg-extension.jpg", sets: 2, reps: "12", weight: 90, restSeconds: 60, kind: "machine", notes: isolationNotes },
        { id: "d2-leg-curl", name: "Leg Curl", photoURL: "/photos/leg-curl.png", sets: 3, reps: "10-12", weight: 80, restSeconds: 60, kind: "machine", notes: isolationNotes },
        // No bike on leg day — Push and Pull keep it.
      ],
    },
    {
      id: "day-3", title: "Day 3 — Pull",
      focus: "Deadlift main lift · machine isolation · bike",
      exercises: [
        { id: "d3-deadlift", name: "Deadlift", photoURL: "/photos/deadlift.webp", sets: 5, reps: "5", weight: 185, restSeconds: 60, kind: "barbell",
          notes: "Main lift — 5x5 at your top weight, starting weight, adjust to your level" },
        { id: "d3-pulldown", name: "Lat Pulldown", photoURL: "/photos/pulldown.jpg", sets: 3, reps: "5", weight: 120, restSeconds: 60, kind: "machine", notes: "Machine isolation — starting weight" },
        { id: "d3-row", name: "Seated Cable Row", photoURL: "/photos/row.webp", sets: 3, reps: "10-12", weight: 110, restSeconds: 60, kind: "machine", notes: "Machine isolation — starting weight" },
        bike("d3-bike"),
      ],
    },
  ];
}
