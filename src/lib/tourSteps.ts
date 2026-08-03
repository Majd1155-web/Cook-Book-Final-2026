/**
 * The guided journey. Each step lives on a route and (optionally) spotlights
 * an element marked with a matching data-tour attribute. Steps without a
 * target render as centered cards. If a target never appears (e.g. hidden on
 * this viewport), the tour skips it gracefully.
 */
export const TOUR_VERSION = "se-tour-v3";

export interface TourStep {
  route: string;
  /** matches [data-tour="..."]; null → centered card */
  target: string | null;
  title: string;
  body: string;
  /** only shown when NEXT_PUBLIC_APP_PLATFORM=MOBILE */
  mobileOnly?: boolean;
}

export const TOUR_STEPS: TourStep[] = [
  {
    route: "/",
    target: null,
    title: "Welcome to your kitchen",
    body: "This is a two-minute walk through everything the app can do — recipes with real USDA nutrition, AI imports, meal planning, and your own nutrition coach. You can leave anytime and replay it later from the Household page.",
  },
  {
    route: "/",
    target: "home-actions",
    title: "Three ways to start cooking",
    body: "Ask the chef invents brand-new dishes for tonight, Add a recipe opens the editor, and What can I make finds dinner in what you already have on hand.",
  },
  {
    route: "/",
    target: "nav",
    title: "Getting around",
    body: "On your phone: Diary, Recipes, Ideas, Plan, and Health live in the tab bar — the Diary first, since it is the daily habit. Shopping, Pantry, and Household sit as quick links on the home screen (and in the top navigation on bigger screens). Your avatar opens Household settings.",
  },
  {
    route: "/recipes",
    target: "recipes-filters",
    title: "Find anything, fast",
    body: "Search by title, ingredient, or cuisine — or filter by tag, cooking time, and favorites. The tag chips scroll sideways on a phone.",
  },
  {
    route: "/recipes",
    target: "recipes-grid",
    title: "The collection",
    body: "Every card opens a magazine-style recipe page: live serving scaling, a metric ⇄ US toggle, a USDA-accurate nutrition panel, comments, and a kitchen diary. “Start cooking” launches Cook Mode — the screen stays awake, steps swipe like cards, and “simmer 20 min” becomes a tappable alarm.",
  },
  {
    route: "/recipes/new",
    target: "import-anywhere",
    title: "Import from anywhere",
    body: "Paste an Instagram reel, TikTok, YouTube video, or any recipe website and AI rebuilds the recipe here. No caption on the post? Use “import from a screenshot” instead — it reads photos of recipes, cookbook pages, even a plated dish.",
  },
  {
    route: "/recipes/new",
    target: "editor-ingredients",
    title: "Nutrition that's never guessed",
    body: "Write ingredients metric-first (grams when you can). On save, every ingredient is matched against the USDA FoodData Central database — anything uncertain gets flagged for you to fix, never silently invented.",
  },
  {
    route: "/ideas",
    target: "ideas-wizard",
    title: "Your AI chef",
    body: "Answer a few quick questions — meal, protein, carbs, time, mood — and get three brand-new dishes invented for tonight, optionally built from your pantry. One tap drops any of them into the editor for review.",
  },
  {
    route: "/pantry",
    target: "fridge-snap",
    title: "Fridge Snap",
    body: "Photograph your fridge, a pantry shelf, or a grocery haul. AI vision reads what's there, you confirm the list, and your pantry fills itself.",
  },
  {
    route: "/pantry",
    target: "pantry-manager",
    title: "What's on hand",
    body: "Tap ingredients to mark them on hand — or add them by name. This list is shared with everyone in your kitchen.",
  },
  {
    route: "/pantry",
    target: "pantry-matches",
    title: "What can we make?",
    body: "Recipes ranked by how much of them you already have, with the missing ingredients spelled out. Full-match recipes get the green bar.",
  },
  {
    route: "/plan",
    target: "plan-board",
    title: "Plan the week",
    body: "Assign recipes to breakfast, lunch, and dinner across the week, with servings per meal. Today is highlighted, and the plan is shared with your whole kitchen.",
  },
  {
    route: "/plan",
    target: "plan-ai",
    title: "20 days, planned in one tap",
    body: "The AI planner fills up to 20 days from your own book — inventing at most a handful of new dishes it reuses like a real batch-cook — and lands each day near your calorie and protein targets. It never touches meals you've already planned.",
  },
  {
    route: "/plan",
    target: "plan-shop",
    title: "One-tap shopping list",
    body: "This consolidates every planned recipe's ingredients — quantities scaled to your planned servings and merged across recipes (all the onions become one line).",
  },
  {
    route: "/shopping",
    target: "shopping-list",
    title: "The shared list",
    body: "Check things off as you shop — it syncs for everyone in the household within seconds. Add one-off items on top, in plain words.",
  },
  {
    route: "/diary",
    target: "diary-day",
    title: "The diary that logs itself",
    body: "Track what you actually eat: pick from your own recipes, type “2 eggs and toast” for an instant AI estimate, or photograph the plate. Calorie and protein rings fill against your targets, water sits one tap away — and it's private to you, not the household.",
  },
  {
    route: "/health",
    target: "health-profile",
    title: "Targets from real science",
    body: "A quick profile computes your daily calories, protein, fiber, and more — using the Mifflin–St Jeor equation and published guidelines (ISSN, IOM, WHO), with every source cited at the bottom of the page. Profiles are private to each member.",
  },
  {
    route: "/health",
    target: "health-week",
    title: "Your week, measured",
    body: "The meals you actually planned, scored against your targets day by day — calories in terracotta, protein in olive. No manual food logging needed.",
  },
  {
    route: "/health",
    target: "health-progress",
    title: "Watch the body follow the plan",
    body: "Log weigh-ins in seconds: the trend chart smooths the noise, your targets recalculate from your latest weight automatically, and streaks + plan adherence keep the habit visible.",
  },
  {
    route: "/health",
    target: "health-report",
    title: "Your week, written up",
    body: "Once a week, get a short report grounded in your real numbers — average calories and protein vs targets, weight movement, water, what you cooked — plus two concrete suggestions drawn from your own book. Nothing invented.",
  },
  {
    route: "/health",
    target: "device-health",
    title: "Your body, from your devices",
    body: "In the mobile app, steps, sleep, and active energy flow in from the phone itself — and pairing an Apple Watch or Galaxy Watch adds heart rate and workouts. It's all preview here until the mobile bridge lands.",
    mobileOnly: true,
  },
  {
    route: "/health",
    target: "health-coach",
    title: "A coach who's read your plan",
    body: "The AI nutritionist sees your targets, this week's planned meals, and what you've been cooking. Ask it anything — it answers from published guidance and defers medical questions to professionals.",
  },
  {
    route: "/household",
    target: "household-invite",
    title: "Your kitchen, your people",
    body: "Share this invite code and whoever joins shares all recipes, plans, and lists with you — while health profiles and coach chats stay private per person. Owners can rename the kitchen or rotate the code anytime.",
  },
  {
    route: "/",
    target: null,
    title: "That's the whole kitchen",
    body: "One last tip: on your phone, open this site in the browser and choose “Add to Home Screen” — it installs as a free app, no app store needed. Replay this tour anytime from the Household page. Now go cook something.",
  },
];
