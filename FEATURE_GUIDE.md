# Feature Guide — The Health Side of the App

A plain-language tour of the newest features: what they are, how you use them, and what
they're actually for. No technical knowledge needed.

---

## The Food Diary

**What it is.** A private daily log of what you actually ate — not what you planned to eat,
not what you cooked for the family, but what went on *your* plate. Each member of the
household has their own diary; nobody else can see it.

**How you use it.** Open the Diary from the menu (or from the Health page). You'll see today,
with arrows to flip back to any previous day. There are three ways to add a meal, and all
three take seconds:

1. **From the book** — pick any recipe from your own collection, say how many servings you
   ate, done. The nutrition comes from the recipe's real, USDA-verified numbers.
2. **Describe it** — type something natural like *"2 fried eggs, toast with butter, black
   coffee."* The AI reads the description and estimates the calories, protein, carbs, and
   fat of that exact portion. You see the estimate first and confirm it before it's logged —
   and if the AI wasn't sure, it says so honestly instead of pretending.
3. **Photograph it** — snap the plate and the AI estimates from the photo. Same idea:
   review, then log. (This is the feature the big apps charge a monthly subscription for.)

There's also a manual option if you'd rather type the numbers from a package label yourself.

**The rings.** At the top of the diary, two rings fill up over the day: the outer ring is
**calories**, the inner ring is **protein** — both measured against *your personal daily
targets* (which the app calculates from your age, height, weight, and goal using published
nutrition science). At a glance you know exactly where you stand: "412 calories left" or
"you've hit your protein for today." If you go over, the ring changes color rather than
hiding it.

**What it's for.** This is the heart of the health side of the app. Whether someone wants to
lose fat, build muscle, or simply eat more mindfully, the diary turns vague intentions
("I should eat better") into a clear daily picture ("I'm 40 grams short on protein — dinner
should fix that"). It's also what feeds the Weekly Report and gives the AI coach real facts
to work with.

---

## The Water Tracker

**What it is.** Eight small glasses drawn right under the rings — a simple daily hydration
goal (roughly two litres).

**How you use it.** Tap a glass each time you drink one. Tap the last filled glass again to
undo. That's the whole feature, on purpose — water tracking only works when it takes less
than a second.

**What it's for.** Hydration quietly affects appetite, energy, and training. The weekly
report includes your water average, so a dry week gets noticed.

---

## The Weekly Report

**What it is.** Once a week (or whenever you press the button on the Health page), the app
writes you a short, personal review of your week — a few warm, direct paragraphs, like a
good coach summing things up.

**How you use it.** Health page → "The week in review" → *Write my report*. Ten seconds
later you get the write-up plus a row of quick stats: days logged, average calories and
protein, how close you ran to your targets, your weight change, water average, and how many
times you cooked.

**What makes it trustworthy.** Every number in the report is computed from your real data
first — the AI is only allowed to *phrase* the numbers, never to invent them. If you only
logged two days, the report says so and gently makes logging itself the goal for next week.
It ends with two concrete suggestions, drawn from your own recipe book, not generic advice.

**What it's for.** Daily numbers tell you about today; the weekly report shows the *trend* —
the thing that actually determines results. It's the difference between "I had a heavy
dinner" and "I've been about 300 calories under target all week and my weight is moving."

---

## How these three work together

Your **profile** sets the targets → the **diary** measures each day against them → the
**water tracker** rounds out the picture → the **weekly report** reads the whole week → and
the **AI coach** (on the Health page) can discuss all of it with you, because it sees the
same numbers. Log a weigh-in and your targets recalculate automatically — the system keeps
itself honest as your body changes.

---

## Device Health — coming with the mobile app

The app is built to become a proper phone app (installed from the App Store / Play Store).
When that version ships, a **Device health** panel appears on the Health page and fills
itself automatically — no manual logging. What it tracks depends on what you own:

### With just your phone (works for everyone)

- **Steps** — counted by the phone's built-in motion sensor as you carry it. Shows how
  active your day really was, beyond workouts.
- **Distance** — how far those steps took you, in kilometres.
- **Active energy** — the calories your movement burned. This is the number that will
  eventually make your daily calorie target *dynamic*: an active day earns a slightly higher
  budget, a desk day a slightly lower one — automatically.
- **Sleep** — the phone's estimate of when you slept. Phone-based sleep detection is
  approximate (it's based on when the phone was still and dark), and the app will label it
  as such rather than dress it up.

### With a smartwatch (Apple Watch or Galaxy Watch)

- **Average heart rate** — your heart rate across the day, measured by the watch's sensor.
  A general signal of daily strain.
- **Resting heart rate** — your heart rate at complete rest. This is one of the most useful
  long-term fitness numbers there is: as fitness improves over months, resting heart rate
  typically drifts *down*. It's a progress marker the scale can't show you.
- **Workout minutes** — time spent in actual recorded exercise sessions.

The panel is honest about hardware: phones simply don't have a heart-rate sensor, so those
numbers only appear when a watch is paired — the app shows them as "unlocked by your watch"
rather than guessing.

### What all of it will be used for

Device data flows into the same picture as everything else: the weekly report can say
*"your steps dropped 30% this week"*, the coach can connect a poor sleep week to appetite,
and your calorie targets can respond to measured activity instead of a fixed estimate.

### Three honest limits (worth knowing when presenting)

1. **Privacy and permission first** — the phone shows its own permission screen, and the app
   reads only what you approve. Health data is never shared with other household members.
2. **Syncing, not spying** — data updates when you open the app (plus periodic background
   refreshes), which is how all major health apps work; phones don't allow constant streaming.
3. **Information, not diagnosis** — the app presents your data and published nutrition
   guidance. It never claims to detect or treat any medical condition, and it says so.
