"use strict";
// The face — a TypeScript port of the workout app's client
// (itself a port of the Workout Plan Space's face, Jamaica
// Live Tiles). Behaviour for behaviour: same screens, same
// train-mode flow, same save/resume contract with the server.
// ---------- helpers ----------
const $ = (sel) => document.querySelector(sel);
function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls)
        e.className = cls;
    if (text != null)
        e.textContent = text;
    return e;
}
function fmtWeight(w) {
    return Number.isInteger(w) ? String(w) : String(Math.round(w * 100) / 100);
}
function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
    return (h > 0 ? h + ":" : "") + mm + ":" + String(s).padStart(2, "0");
}
function fmtRestPill(sec) {
    if (sec === 30)
        return "30 sec";
    if (sec % 60 === 0)
        return sec / 60 + " min";
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
function fmtDate(iso) {
    const d = new Date(iso);
    return (d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) +
        " · " +
        d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
}
function lowerFirst(s) {
    return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}
let toastTimer;
function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => t.classList.remove("show"), 2400);
}
async function api(path, opts) {
    const res = await fetch(path, Object.assign({ headers: { "Content-Type": "application/json" } }, opts || {}));
    if (!res.ok) {
        let m = res.statusText;
        try {
            m = (await res.json()).error || m;
        }
        catch (e) { /* keep statusText */ }
        throw new Error(m);
    }
    return res.status === 204 ? null : res.json();
}
// ---------- step-derived helpers ----------
function loadLine(step) {
    if (step.perSideText)
        return step.perSideText;
    if (step.stepKind === "bike")
        return "12 min easy spin";
    return fmtWeight(step.weight) + " lbs";
}
function phaseTitle(step) {
    if (step.stepKind === "bike")
        return "FINISHER";
    if (step.stepKind === "ramp")
        return step.color === "yellow" ? "FINAL RAMP" : "RAMP " + step.stepNumber;
    return "WORK SET " + step.stepNumber;
}
function phaseShort(step) {
    if (step.stepKind === "bike")
        return "Finisher";
    if (step.stepKind === "ramp")
        return step.color === "yellow" ? "Final ramp" : "Ramp " + step.stepNumber;
    return "Work set " + step.stepNumber;
}
function estMinutes(steps) {
    if (!steps || !steps.length)
        return 0;
    let rest = 0, weighted = 0;
    for (const s of steps) {
        rest += s.restSeconds || 0;
        if (s.stepKind !== "bike")
            weighted++;
    }
    return Math.round((rest + 45 * weighted) / 60);
}
function dayNamePart(title) {
    const parts = String(title || "").split("—");
    return (parts.length > 1 ? parts[parts.length - 1] : parts[0]).trim();
}
function workDoneTotal(wsd) {
    let n = 0;
    if (wsd)
        for (const k in wsd)
            n += wsd[k] || 0;
    return n;
}
let state = { plan: [], history: [], progress: null };
let screen = "plan"; // "plan" | "train"
let planTab = "plan"; // "plan" | "history"
let selectedDay = 0;
let renaming = false;
let editingId = null;
const photosOpen = new Set();
let stepsCache = {};
let train = null;
async function load() {
    state = (await api("/api/state"));
    if (state.progress)
        selectedDay = state.progress.dayIndex;
    if (selectedDay >= state.plan.length)
        selectedDay = 0;
    stepsCache = {};
    await Promise.all(state.plan.map(async (_day, di) => {
        try {
            stepsCache[di] = (await api("/api/steps?day=" + di));
        }
        catch (e) {
            stepsCache[di] = null;
        }
    }));
    render();
}
function show(name) {
    screen = name;
    $("#screen-plan").classList.toggle("hidden", name !== "plan");
    $("#screen-train").classList.toggle("hidden", name !== "train");
    render();
}
function render() {
    if (screen === "plan")
        renderPlan();
    else if (screen === "train")
        renderTrain();
    updateHeaderTimer();
}
// ---------- header timer ----------
function elapsedOf(startedAt) {
    return Math.floor(Date.now() / 1000) - startedAt;
}
function updateHeaderTimer() {
    const t = $("#timer");
    if (train) {
        t.textContent = fmtClock(elapsedOf(train.startedAt));
        return;
    }
    if (state.progress)
        t.textContent = "In progress · " + fmtClock(elapsedOf(state.progress.startedAt));
    else
        t.textContent = "";
}
function tickTimer() {
    updateHeaderTimer();
    if (!train)
        return;
    const clock = document.querySelector("#train-clock");
    const status = document.querySelector("#train-status");
    const banner = document.querySelector("#train-banner");
    if (clock)
        clock.textContent = fmtClock(elapsedOf(train.startedAt));
    if (status)
        status.textContent = trainStatusText();
    if (banner)
        banner.classList.toggle("over", elapsedOf(train.startedAt) > 2700);
}
function trainStatusText() {
    if (!train)
        return "";
    const m = train.steps.length;
    const over = elapsedOf(train.startedAt) > 2700;
    return ("Step " + Math.min(train.stepIndex + 1, m) + " of " + m + " · " +
        workDoneTotal(train.workSetsDone) + " work sets done" +
        (over ? " — past 45, wrap up" : ""));
}
// ---------- plan screen ----------
function renderPlan() {
    const root = $("#screen-plan");
    root.innerHTML = "";
    // Resume banner
    if (state.progress) {
        const p = state.progress;
        const day = state.plan[p.dayIndex];
        const steps = stepsCache[p.dayIndex];
        const banner = el("div", "banner");
        banner.appendChild(el("div", "eyebrow", "Workout in progress"));
        banner.appendChild(el("div", "resume-title", "▶ Resume workout"));
        if (day && steps && steps.length) {
            const cur = steps[Math.min(p.stepIndex, steps.length - 1)];
            banner.appendChild(el("div", "b-line1", day.title + " — step " + (p.stepIndex + 1) + " of " + steps.length +
                ", on " + cur.exerciseName + " (" + phaseShort(cur) + ")"));
        }
        else if (day) {
            banner.appendChild(el("div", "b-line1", day.title + " — step " + (p.stepIndex + 1)));
        }
        banner.appendChild(el("div", "b-line2", workDoneTotal(p.workSetsDone) + " work sets done so far · Pick up right where you left off."));
        banner.onclick = () => startTrain(p.dayIndex, true);
        root.appendChild(banner);
        const discard = el("button", "discard-full", "Discard this workout instead");
        discard.onclick = async () => {
            try {
                await api("/api/progress", { method: "DELETE" });
                state.progress = null;
                toast("Progress discarded");
                render();
            }
            catch (e) {
                toast("Discard failed: " + e.message);
            }
        };
        root.appendChild(discard);
    }
    // Week header
    const week = el("div", "week-head");
    const wleft = el("div");
    wleft.appendChild(el("div", "kicker", "3× a week · 45 min"));
    week.appendChild(wleft);
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    const doneWeek = state.history.filter((s) => new Date(s.date).getTime() >= cutoff).length;
    const wright = el("div", "week-count");
    const cnt = el("div");
    cnt.appendChild(el("span", "num", String(doneWeek)));
    cnt.appendChild(el("span", "of", " / " + state.plan.length));
    wright.appendChild(cnt);
    wright.appendChild(el("div", "sub", "sessions this week · " + state.history.length + " logged total"));
    week.appendChild(wright);
    root.appendChild(week);
    if (!state.plan.length) {
        root.appendChild(el("p", "empty-note", "No days in the plan yet."));
        return;
    }
    if (selectedDay >= state.plan.length)
        selectedDay = 0;
    // Day-picker grid
    const grid = el("div", "day-grid");
    state.plan.forEach((day, di) => {
        const card = el("button", "day-card" + (di === selectedDay ? " sel" : ""));
        card.appendChild(el("div", "d-kicker", "Day " + (di + 1)));
        card.appendChild(el("div", "d-name", dayNamePart(day.title)));
        card.appendChild(el("div", "d-focus", day.focus || ""));
        card.appendChild(el("div", "d-meta", day.exercises.length + " exercises · ~" + estMinutes(stepsCache[di]) + " min"));
        card.onclick = () => {
            selectedDay = di;
            renaming = false;
            render();
        };
        grid.appendChild(card);
    });
    root.appendChild(grid);
    // Start button
    const day = state.plan[selectedDay];
    const progHere = state.progress && state.progress.dayIndex === selectedDay;
    const start = el("button", "start-btn", progHere
        ? "▶ Resume " + day.title + " — where you left off"
        : "▶ Start " + day.title + " — 45 min");
    start.onclick = () => {
        if (state.progress && state.progress.dayIndex !== selectedDay) {
            toast("Finish or discard the workout in progress first");
            return;
        }
        startTrain(selectedDay, !!progHere);
    };
    root.appendChild(start);
    // Tabs row
    const tabs = el("div", "tabs");
    const tabPlan = el("button", planTab === "plan" ? "on" : "", "Plan");
    tabPlan.onclick = () => { planTab = "plan"; render(); };
    const tabHist = el("button", planTab === "history" ? "on" : "", "History (" + state.history.length + ")");
    tabHist.onclick = () => { planTab = "history"; render(); };
    tabs.append(tabPlan, tabHist);
    root.appendChild(tabs);
    if (planTab === "history")
        renderHistoryInto(root);
    else
        renderDayInto(root, day, selectedDay);
}
function renderDayInto(root, day, di) {
    const headWrap = el("div");
    if (renaming) {
        renameFormInto(headWrap, day, di);
    }
    else {
        const heading = el("div", "day-heading");
        const left = el("div");
        const title = el("div", "dh-title");
        title.appendChild(document.createTextNode(day.title));
        if (day.focus) {
            title.appendChild(el("span", "focus-part", " — " + day.focus));
        }
        left.appendChild(title);
        left.appendChild(el("div", "dh-sub", "~" + estMinutes(stepsCache[di]) + " min of work at the listed rests"));
        const ren = el("button", "small-btn", "Rename");
        ren.onclick = () => { renaming = true; render(); };
        heading.append(left, ren);
        headWrap.appendChild(heading);
    }
    root.appendChild(headWrap);
    // Ladder legend
    const legend = el("div", "legend");
    const seg = (color, text) => {
        const s = el("span");
        const d = el("span", null, "● ");
        d.style.color = color;
        s.append(d, document.createTextNode(text + "  "));
        return s;
    };
    legend.append(seg("#16a34a", "Green — ramp up · 10 reps · rest 30 sec"), seg("#facc15", "Yellow — final ramp · 8 reps · rest 30 sec"), seg("#ea580c", "Orange — work sets · 5 reps · rest 1 min"), el("span", "note", "Over 10 reps? Listed reps & rest stay as they are."));
    root.appendChild(legend);
    // Exercise rows
    const steps = stepsCache[di] || [];
    day.exercises.forEach((ex, ei) => root.appendChild(exerciseCard(day, di, ex, ei, steps)));
    // Add-exercise panel
    root.appendChild(addPanel(di));
}
function renameFormInto(wrap, day, di) {
    const form = el("form", "edit");
    const titleLab = el("label", null, "Day title");
    const titleIn = el("input");
    titleIn.type = "text";
    titleIn.value = day.title;
    titleLab.appendChild(titleIn);
    const focusLab = el("label", null, "Focus");
    const focusIn = el("input");
    focusIn.type = "text";
    focusIn.value = day.focus;
    focusLab.appendChild(focusIn);
    const actions = el("div", "form-actions");
    const save = el("button", "save-btn", "Save");
    save.type = "submit";
    const cancel = el("button", "cancel-btn", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => { renaming = false; render(); };
    actions.append(save, cancel);
    form.append(titleLab, focusLab, actions);
    form.onsubmit = async (ev) => {
        ev.preventDefault();
        try {
            await api("/api/days/" + di, { method: "PUT", body: JSON.stringify({ title: titleIn.value, focus: focusIn.value }) });
            state.plan[di].title = titleIn.value;
            state.plan[di].focus = focusIn.value;
            renaming = false;
            toast("Renamed");
            render();
        }
        catch (e) {
            toast("Rename failed: " + e.message);
        }
    };
    wrap.appendChild(form);
    wrap.appendChild(el("div", "dh-sub", "~" + estMinutes(stepsCache[di]) + " min of work at the listed rests"));
}
function exerciseCard(day, di, ex, ei, steps) {
    const card = el("div", "ex-card");
    const top = el("div", "ex-top");
    const left = el("div");
    left.appendChild(el("div", "ex-name", ex.name));
    const exSteps = steps.filter((s) => s.exerciseIndex === ei);
    const workStep = exSteps.find((s) => s.stepKind === "work");
    const rampSteps = exSteps.filter((s) => s.stepKind === "ramp");
    const dose = el("div", "ex-dose");
    if (ex.kind === "bike") {
        dose.textContent = ex.reps;
    }
    else {
        dose.appendChild(document.createTextNode(ex.sets + " × " + ex.reps));
        if (ex.weight > 0) {
            let suffix = " @ " + fmtWeight(ex.weight) + " lbs";
            if (workStep && workStep.perSideText)
                suffix += " — load " + lowerFirst(workStep.perSideText);
            dose.appendChild(el("span", "load", suffix));
        }
    }
    left.appendChild(dose);
    const restParts = [];
    if (ex.restSeconds > 0)
        restParts.push("Rest " + ex.restSeconds + "s");
    if (ex.notes)
        restParts.push(ex.notes);
    if (restParts.length)
        left.appendChild(el("div", "ex-rest", restParts.join(" · ")));
    top.appendChild(left);
    // move / edit / delete cluster
    const btns = el("div", "ex-btns");
    const up = el("button", null, "↑");
    up.title = "Move up";
    const down = el("button", null, "↓");
    down.title = "Move down";
    const edit = el("button", null, "Edit");
    const del = el("button", "del", "✕");
    del.title = "Remove exercise";
    up.disabled = ei === 0;
    down.disabled = ei === day.exercises.length - 1;
    const move = async (dir) => {
        try {
            await api("/api/days/" + di + "/exercises/" + ei + "/move", { method: "POST", body: JSON.stringify({ dir }) });
            await load();
        }
        catch (e) {
            toast("Move failed: " + e.message);
        }
    };
    up.onclick = () => move("up");
    down.onclick = () => move("down");
    edit.onclick = () => {
        editingId = editingId === ex.id ? null : ex.id;
        render();
    };
    del.onclick = async () => {
        try {
            await api("/api/days/" + di + "/exercises/" + ei, { method: "DELETE" });
            editingId = null;
            await load();
            toast("Exercise removed");
        }
        catch (e) {
            toast("Remove failed: " + e.message);
        }
    };
    btns.append(up, down, edit, del);
    top.appendChild(btns);
    card.appendChild(top);
    // ladder summary
    if (ex.kind !== "bike" && (rampSteps.length || workStep)) {
        const lad = el("div", "ladder");
        if (rampSteps.length) {
            const line = el("div");
            line.appendChild(el("span", "lead-g", "Ramp up:"));
            line.appendChild(document.createTextNode(" " + rampSteps.map(loadLine).join(" → ")));
            lad.appendChild(line);
        }
        if (workStep) {
            const line = el("div");
            line.appendChild(el("span", "lead-o", "Then " + ex.sets + " work sets:"));
            line.appendChild(document.createTextNode(" " + loadLine(workStep)));
            lad.appendChild(line);
        }
        card.appendChild(lad);
    }
    // edit form
    if (editingId === ex.id) {
        const fs = fieldSet(ex, null);
        const actions = el("div", "form-actions");
        const save = el("button", "save-btn", "Save");
        save.type = "submit";
        const cancel = el("button", "cancel-btn", "Cancel");
        cancel.type = "button";
        cancel.onclick = () => { editingId = null; render(); };
        actions.append(save, cancel);
        fs.form.appendChild(actions);
        fs.form.onsubmit = async (ev) => {
            ev.preventDefault();
            try {
                await api("/api/days/" + di + "/exercises/" + ei, { method: "PUT", body: JSON.stringify(fs.read(ex.id)) });
                editingId = null;
                await load();
                toast("Saved");
            }
            catch (e) {
                toast("Save failed: " + e.message);
            }
        };
        card.appendChild(fs.form);
    }
    // form photo toggle
    if (ex.photoURL) {
        const open = photosOpen.has(ex.id);
        const toggle = el("button", "photo-toggle");
        toggle.appendChild(el("span", null, "Form photo"));
        toggle.appendChild(el("span", null, open ? "▴" : "▾"));
        toggle.onclick = () => {
            if (open)
                photosOpen.delete(ex.id);
            else
                photosOpen.add(ex.id);
            render();
        };
        card.appendChild(toggle);
        if (open) {
            const fig = el("div", "photo-fig");
            const img = el("img");
            img.src = ex.photoURL;
            img.alt = ex.name;
            img.loading = "lazy";
            fig.appendChild(img);
            fig.appendChild(el("div", "photo-cap", "Match this form — " + ex.name + ", done right."));
            card.appendChild(fig);
        }
    }
    return card;
}
function fieldSet(ex, onlyKeys) {
    const form = el("form", "edit");
    const fields = {};
    const want = (k) => !onlyKeys || onlyKeys.includes(k);
    const addField = (key, label, type, value) => {
        if (!want(key))
            return;
        const lab = el("label", null, label);
        let input;
        if (type === "select") {
            input = el("select");
            for (const k of ["barbell", "machine", "plate-machine", "bike"]) {
                const o = el("option", null, k);
                o.value = k;
                input.appendChild(o);
            }
            input.value = String(value);
        }
        else {
            input = el("input");
            input.type = type;
            input.value = String(value);
            if (type === "number")
                input.step = "any";
        }
        lab.appendChild(input);
        form.appendChild(lab);
        fields[key] = input;
    };
    addField("name", "Name", "text", ex.name);
    addField("sets", "Sets", "number", ex.sets);
    addField("reps", "Reps (free text, e.g. 10-12)", "text", ex.reps);
    addField("weight", "Weight (lb)", "number", ex.weight);
    addField("restSeconds", "Rest (seconds)", "number", ex.restSeconds);
    addField("kind", "Kind", "select", ex.kind);
    addField("notes", "Notes", "text", ex.notes || "");
    addField("photoURL", "Photo URL", "text", ex.photoURL || "");
    return {
        form,
        read(id) {
            return {
                id: id || "",
                name: fields.name.value,
                sets: parseInt(fields.sets.value, 10) || 0,
                reps: fields.reps.value,
                weight: parseFloat(fields.weight.value) || 0,
                restSeconds: parseInt(fields.restSeconds.value, 10) || 0,
                kind: fields.kind.value,
                notes: fields.notes.value,
                photoURL: fields.photoURL.value,
            };
        },
    };
}
function addPanel(di) {
    const panel = el("div", "add-panel");
    panel.appendChild(el("div", "add-title", "Add an exercise"));
    const blank = { id: "", name: "", sets: 3, reps: "10", weight: 0, restSeconds: 60, kind: "machine", notes: "", photoURL: "" };
    const fs = fieldSet(blank, null);
    const submit = el("button", "add-submit", "Add to this day");
    submit.type = "submit";
    fs.form.appendChild(submit);
    fs.form.onsubmit = async (ev) => {
        ev.preventDefault();
        const body = fs.read("");
        if (!body.name.trim()) {
            toast("Give the exercise a name first");
            return;
        }
        try {
            await api("/api/days/" + di + "/exercises", { method: "POST", body: JSON.stringify(body) });
            await load();
            toast("Exercise added");
        }
        catch (e) {
            toast("Add failed: " + e.message);
        }
    };
    panel.appendChild(fs.form);
    return panel;
}
// ---------- history view ----------
function renderHistoryInto(root) {
    if (!state.history.length) {
        root.appendChild(el("div", "empty-card", "No workouts logged yet"));
        return;
    }
    for (const sess of state.history) {
        const card = el("div", "sess-card");
        const head = el("div", "sess-head");
        const title = el("div", "sess-title");
        title.appendChild(document.createTextNode(sess.dayTitle));
        title.appendChild(el("span", "sess-date", " · " + fmtDate(sess.date)));
        const del = el("button", "sess-del", "Delete");
        del.onclick = async () => {
            try {
                await api("/api/history/" + encodeURIComponent(sess.id), { method: "DELETE" });
                await load();
                toast("Session deleted");
            }
            catch (e) {
                toast("Delete failed: " + e.message);
            }
        };
        head.append(title, del);
        card.appendChild(head);
        const mins = Math.round(sess.durationSeconds / 60);
        card.appendChild(el("div", "sess-meta", mins + " min · " + sess.entries.length + (sess.entries.length === 1 ? " lift" : " lifts")));
        for (const e of sess.entries) {
            const row = el("div", "entry-row");
            row.appendChild(el("span", null, e.exercise));
            row.appendChild(el("span", "amt", e.sets + " × " + e.reps + " @ " + fmtWeight(e.weight) + " lbs"));
            card.appendChild(row);
        }
        root.appendChild(card);
    }
}
// ---------- train screen ----------
async function startTrain(dayIndex, resume) {
    let steps = stepsCache[dayIndex];
    if (!steps) {
        try {
            steps = (await api("/api/steps?day=" + dayIndex));
            stepsCache[dayIndex] = steps;
        }
        catch (e) {
            toast("Could not load the workout: " + e.message);
            return;
        }
    }
    if (!steps || !steps.length) {
        toast("This day has no exercises");
        return;
    }
    const p = resume && state.progress && state.progress.dayIndex === dayIndex ? state.progress : null;
    train = {
        dayIndex,
        steps,
        stepIndex: p ? Math.min(p.stepIndex, steps.length) : 0,
        startedAt: p ? p.startedAt : Math.floor(Date.now() / 1000),
        workSetsDone: p ? p.workSetsDone || {} : {},
        timerInt: null,
        resumed: !!p,
        saveState: p ? "saved" : "saving",
        logging: false,
    };
    show("train");
    train.timerInt = window.setInterval(tickTimer, 500);
    tickTimer();
    if (!p)
        await saveProgress();
}
async function saveProgress() {
    if (!train)
        return;
    train.saveState = "saving";
    updateSaveLine();
    const body = {
        dayIndex: train.dayIndex,
        stepIndex: train.stepIndex,
        workSetsDone: train.workSetsDone,
        startedAt: train.startedAt,
    };
    try {
        await api("/api/progress", { method: "POST", body: JSON.stringify(body) });
        state.progress = body;
        train.saveState = "saved";
    }
    catch (e) {
        train.saveState = "failed";
    }
    updateSaveLine();
}
function buildSaveLine() {
    if (!train)
        return el("div");
    if (train.saveState === "saving")
        return el("div", "save-line", "Saving…");
    if (train.saveState === "failed") {
        const b = el("button", "save-line", "Couldn't save — tap to try saving again.");
        b.onclick = () => saveProgress();
        return b;
    }
    return el("div", "save-line", "Progress saved ✓ — leave anytime, you'll land right back on this step.");
}
function buildSaveLineWrap() {
    const wrap = el("div");
    wrap.id = "save-line-slot";
    wrap.appendChild(buildSaveLine());
    return wrap;
}
function updateSaveLine() {
    const old = document.querySelector("#save-line-slot");
    if (old)
        old.replaceWith(buildSaveLineWrap());
}
function stopTrainTimer() {
    if (train && train.timerInt)
        window.clearInterval(train.timerInt);
}
function renderTrain() {
    const root = $("#screen-train");
    root.innerHTML = "";
    if (!train) {
        root.appendChild(el("p", "empty-note", "No workout running."));
        const back = el("button", "small-btn navy", "Back to plan");
        back.onclick = () => show("plan");
        root.appendChild(back);
        return;
    }
    const day = state.plan[train.dayIndex];
    const steps = train.steps;
    const m = steps.length;
    const elapsed = elapsedOf(train.startedAt);
    const over = elapsed > 2700;
    // timer banner
    const banner = el("div", "timer-banner" + (over ? " over" : ""));
    banner.id = "train-banner";
    banner.appendChild(el("div", "tb-eyebrow", (day ? day.title : "").toUpperCase() + " · TARGET 45:00"));
    const clock = el("div", "tb-clock", fmtClock(elapsed));
    clock.id = "train-clock";
    banner.appendChild(clock);
    const status = el("div", "tb-status", trainStatusText());
    status.id = "train-status";
    banner.appendChild(status);
    root.appendChild(banner);
    // progress bar
    const track = el("div");
    track.id = "progress-track";
    const fill = el("div");
    fill.id = "progress-fill";
    fill.style.width = (m ? (train.stepIndex / m) * 100 : 0) + "%";
    track.appendChild(fill);
    root.appendChild(track);
    // controls row
    const controls = el("div", "train-controls");
    const leave = el("button", "leave-btn", "← Leave — progress is saved");
    leave.onclick = () => {
        stopTrainTimer();
        train = null;
        show("plan");
    };
    const discard = el("button", "discard-link", "Discard workout");
    discard.onclick = async () => {
        try {
            await api("/api/progress", { method: "DELETE" });
        }
        catch (e) { /* already gone */ }
        state.progress = null;
        stopTrainTimer();
        train = null;
        toast("Workout discarded");
        show("plan");
    };
    controls.append(leave, discard);
    root.appendChild(controls);
    if (train.resumed)
        root.appendChild(el("div", "resumed-line", "Picked up right where you left off."));
    root.appendChild(buildSaveLineWrap());
    // the big button
    const btn = el("button");
    btn.id = "bigbtn";
    if (train.stepIndex >= m) {
        btn.className = "log";
        btn.appendChild(el("div", "bb-check", "✓"));
        btn.appendChild(el("div", "bb-done", "Workout done"));
        const total = steps.filter((s) => s.stepKind === "work").length;
        btn.appendChild(el("div", "bb-done-sub", total + " work sets · " + fmtClock(elapsed)));
        const foot = el("div", "bb-foot");
        foot.appendChild(el("div", "bb-tap", train.logging ? "LOGGING…" : "TAP TO LOG IT"));
        btn.appendChild(foot);
        btn.onclick = () => {
            if (train && !train.logging)
                logWorkout();
        };
        root.appendChild(btn);
        return;
    }
    const s = steps[train.stepIndex];
    btn.className = s.color;
    btn.appendChild(el("div", "bb-eyebrow", "LIFT " + (s.exerciseIndex + 1) + " OF " + (day ? day.exercises.length : 0) +
        " · STEP " + (train.stepIndex + 1) + " OF " + m));
    btn.appendChild(el("div", "bb-name", s.exerciseName));
    btn.appendChild(el("div", "bb-phase", phaseTitle(s)));
    if (s.stepKind === "bike") {
        btn.appendChild(el("div", "bb-load", "12 min easy spin"));
    }
    else {
        btn.appendChild(el("div", "bb-load", s.perSideText ? s.perSideText : fmtWeight(s.weight) + " lbs"));
        btn.appendChild(el("div", "bb-sub", fmtWeight(s.weight) + " lbs total · " + s.reps + " reps"));
    }
    if (s.stepKind !== "bike" && !s.isLast && s.restSeconds > 0) {
        btn.appendChild(el("div", "bb-rest", "Rest after this: " + fmtRestPill(s.restSeconds)));
    }
    const foot = el("div", "bb-foot");
    foot.appendChild(el("div", "bb-tap", "TAP WHEN DONE ✓"));
    let nextText;
    if (s.isLast) {
        nextText = "Last step — next tap finishes the workout";
    }
    else {
        const next = steps[train.stepIndex + 1];
        nextText = next.exerciseIndex !== s.exerciseIndex
            ? "Next lift: " + next.exerciseName
            : "Next: " + phaseShort(next) + " — " + loadLine(next);
    }
    foot.appendChild(el("div", "bb-next", nextText));
    btn.appendChild(foot);
    btn.onclick = advanceStep;
    root.appendChild(btn);
}
async function advanceStep() {
    if (!train)
        return;
    const s = train.steps[train.stepIndex];
    if (s && s.stepKind === "work") {
        train.workSetsDone[s.exerciseId] = (train.workSetsDone[s.exerciseId] || 0) + 1;
    }
    train.stepIndex++;
    train.saveState = "saving";
    renderTrain();
    tickTimer();
    await saveProgress();
}
async function logWorkout() {
    if (!train || train.logging)
        return;
    train.logging = true;
    renderTrain();
    const duration = Math.max(0, Math.floor(Date.now() / 1000) - train.startedAt);
    try {
        await api("/api/log", {
            method: "POST",
            body: JSON.stringify({ dayIndex: train.dayIndex, startedAt: train.startedAt, durationSeconds: duration }),
        });
    }
    catch (e) {
        train.logging = false;
        renderTrain();
        toast("Log failed: " + e.message);
        return;
    }
    stopTrainTimer();
    train = null;
    state.progress = null;
    planTab = "history";
    await load();
    show("plan");
    toast("Workout logged");
}
// ---------- boot ----------
load().catch((e) => toast("Load failed: " + e.message));
