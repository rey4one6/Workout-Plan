// The store — a TypeScript port of the Go app's store.go.
// It owns the single JSON state file. Every write is atomic:
// the new state goes to a temp file in the same directory and
// is renamed over the old one, so a crash mid-write never
// corrupts the state. Node runs this single-threaded, so the
// Go mutex becomes a simple synchronous update.

import * as fs from "fs";
import * as path from "path";
import { State } from "./model";
import { SeedPlan } from "./seed";

export class Store {
  private file: string;
  private state: State;

  constructor(dataDir: string, seedFile?: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.file = path.join(dataDir, "state.json");
    if (fs.existsSync(this.file)) {
      this.state = JSON.parse(fs.readFileSync(this.file, "utf8")) as State;
    } else if (seedFile && fs.existsSync(seedFile)) {
      // First run with a carried state (the Space's plan and
      // history, exported from the original app): adopt it wholesale.
      this.state = JSON.parse(fs.readFileSync(seedFile, "utf8")) as State;
      this.save();
    } else {
      this.state = { plan: SeedPlan(), history: [], progress: null };
      this.save();
    }
    if (!this.state.plan) this.state.plan = SeedPlan();
    if (!this.state.history) this.state.history = [];
    if (this.state.progress === undefined) this.state.progress = null;
  }

  getState(): State {
    return this.state;
  }

  update(fn: (st: State) => void): void {
    fn(this.state);
    this.save();
  }

  private save(): void {
    const data = JSON.stringify(this.state, null, 2);
    const tmp = path.join(
      path.dirname(this.file),
      `state-${process.pid}-${Date.now()}.tmp`
    );
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, this.file);
  }
}
