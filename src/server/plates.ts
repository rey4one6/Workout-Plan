// Plate math — a TypeScript port of the Go app's plates.go,
// behaviour for behaviour.

// BarWeight is the standard Olympic bar, in lbs.
export const BarWeight = 45.0;

// plateSet is the per-side plate inventory, largest first.
const plateSet = [45, 35, 25, 10, 5, 2.5];

export interface PlateResult {
  perSide: number[];
  total: number;
}

// greedyPlates fills a per-side target greedily, largest plate
// first. The leftover that no plate can cover is simply dropped,
// which is what rounds the total down to something loadable.
function greedyPlates(perSideTarget: number): number[] {
  const out: number[] = [];
  let remaining = perSideTarget;
  for (const p of plateSet) {
    while (remaining >= p - 1e-9) {
      out.push(p);
      remaining -= p;
    }
  }
  return out;
}

function sumPlates(plates: number[]): number {
  return plates.reduce((a, p) => a + p, 0);
}

// BarbellPlates works out the per-side plates for a barbell
// target total (bar included). A target at or below the bar is
// just the bar.
export function BarbellPlates(target: number): PlateResult {
  if (target <= BarWeight) {
    return { perSide: [], total: BarWeight };
  }
  const perSide = greedyPlates((target - BarWeight) / 2);
  return { perSide, total: BarWeight + 2 * sumPlates(perSide) };
}

// PlateMachinePlates works out the per-side plates for a
// plate-loaded machine (e.g. a leg press sled). There is no bar
// weight: the target total is split evenly across the two sides.
export function PlateMachinePlates(target: number): PlateResult {
  if (target <= 0) {
    return { perSide: [], total: 0 };
  }
  const perSide = greedyPlates(target / 2);
  return { perSide, total: 2 * sumPlates(perSide) };
}

// MachineWeight rounds a stack weight to the nearest 5 lbs, the
// smallest step most pin-loaded stacks offer.
export function MachineWeight(target: number): number {
  return Math.round(target / 5) * 5;
}

// LoadFor returns the actual weight to use for one step of an
// exercise at a given target weight, applying the plate math for
// the exercise's kind.
export function LoadFor(kind: string, target: number): PlateResult {
  switch (kind) {
    case "barbell":
      return BarbellPlates(target);
    case "plate-machine":
      return PlateMachinePlates(target);
    default: // machine, cable, anything stack-based
      return { perSide: [], total: MachineWeight(target) };
  }
}

// FormatWeight prints a weight the way a person says it: whole
// numbers without a decimal point, halves as-is (102.5).
export function FormatWeight(w: number): string {
  if (w === Math.trunc(w)) return String(Math.trunc(w));
  return String(w);
}

// FormatPlates renders a per-side plate list as counts: runs of
// the same plate collapse to "N×W", joined with " + ", e.g.
// [45, 45, 45] -> "3×45" and [45, 10] -> "1×45 + 1×10".
export function FormatPlates(perSide: number[]): string {
  if (perSide.length === 0) return "";
  const parts: string[] = [];
  for (let i = 0; i < perSide.length; ) {
    let j = i;
    while (j < perSide.length && perSide[j] === perSide[i]) j++;
    parts.push(`${j - i}×${FormatWeight(perSide[i])}`);
    i = j;
  }
  return parts.join(" + ");
}

// FormatPerSide is the load line shown everywhere (plan dose,
// big button): the plate counts for one side, e.g. "1×25 each
// side". An empty barbell is "Just the empty bar"; a plate
// machine with nothing loaded is "No plates each side". It
// returns "" when the exercise has no plates at all (stack
// machines, bike).
export function FormatPerSide(kind: string, perSide: number[]): string {
  switch (kind) {
    case "barbell":
      return perSide.length === 0 ? "Just the empty bar" : FormatPlates(perSide) + " each side";
    case "plate-machine":
      return perSide.length === 0 ? "No plates each side" : FormatPlates(perSide) + " each side";
    default:
      return "";
  }
}
