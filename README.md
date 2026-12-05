<p align="center">
  <img src="./static/logo-plate.webp" alt="Workout Plan — a weight plate" width="150">
</p>

<h1 align="center">Workout Plan</h1>

<p align="center">
  <em>A self-hosted workout tracker. Your gym, your data, your machine.</em> 💪🏿<br>
  <img src="https://img.shields.io/badge/License-AGPL_v3-blue.svg" alt="Licence: AGPLv3">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
</p>

---

> I'm a dad. I'm fat. And I need to work out. 3 days a week keeps me
> strong and active for my toddler son.
>
> Take this app. Do what you want with it. Improve it. So that I have
> something to use for years to come.

That's the whole pitch. This app is meant to be **taken** — fork it,
change it, make it better, and use your version for years. The licence
(AGPLv3) asks one thing back: improvements you hand out or serve to
others stay public, so the next dad gets them too.

## 🏋🏿‍♂️ What it is

A workout tracker that runs entirely on your own machine. One less
account, one less subscription, no data leaving the house.

**The plan** — three days a week, about 45 minutes a day:

| Day | Focus | Main lift |
| --- | --- | --- |
| Day 1 | Push | Barbell Bench Press — 5×5 |
| Day 2 | Legs | Barbell Back Squat — 5×5 |
| Day 3 | Pull | Deadlift — 5×5 |

Each day adds machine isolations and a short bike finisher.

**Train mode** — one big button carries the whole workout: the current
lift, the current step, and the plate load spelled out per side
("1×25 each side", "Just the empty bar"). Warm-up ramps climb
40/55/70/85% of the work weight; every tap advances; only the work
sets get logged.

**History** — finished sessions land in a history list, stored in a
single JSON file next to the app.

**Form photos** — every exercise carries a demonstration photo, served
locally. The app never reaches out to a CDN.

TypeScript end to end (server and client), zero runtime dependencies —
the server is Node's built-in `http` module and nothing else.

## 🚀 Run it

You need git and Docker with Compose. Copy and paste exactly this:

```sh
git clone https://github.com/rey4one6/Workout-Plan.git
cd Workout-Plan
docker compose up
```

Then open http://localhost:8081 — the app is up, with the 3-day plan
loaded and an empty history ready for your first session.

That's the whole install; there is nothing else to assemble. The first
run seeds the plan (and the bundled form photos) into `./data/`; after
that, `./data/state.json` is the truth — your plan edits and logged
sessions live there and survive rebuilds. Leave it running in the
background instead with `docker compose up -d`. Stop it with
`docker compose down`; your data stays in `./data/`.

## 🔧 Make it yours

The seed plan is a starting point, not a prescription: edit exercises,
sets, reps, weights and rests in the app, or edit
`data-seed/seed-state.json` before the first run. Weights are in
pounds; barbell math assumes a 45 lb bar.

## 📜 Licence

AGPLv3 — see [LICENSE](LICENSE). Take it, use it, change it, share it;
anything you hand out or serve to others carries the same licence, so
the improvements stay public for everyone who takes it next.
