# Prep Counter

High-protein meal prep for two: 117 recipes (breakfasts, lunches, snacks, dinners) built around ground beef, chicken, and turkey, with a flexible weekly list, a shopping list, a pantry and freezer tracker, ratings, and sharing.

Live site: https://bobloblaw55.github.io/meal-prep/

## How it works

- **Dinners** make tonight's dinner plus tomorrow's lunch for both people. **Breakfasts** make 4 mornings each.
- Every recipe lists a bigger and a smaller portion with estimated macros, so both protein goals are visible at a glance.
- **This week** is a plain list of recipes with no days attached. Add or remove them from any recipe card (the + button), the recipe page, or the pickers on This week. "Suggest one" and "Fill out the week" lean toward top-rated recipes and meat already in the freezer, and avoid repeats from the last two weeks. Mark a recipe "Made it" once it's cooked.
- **Shopping** covers every recipe on This week that isn't made yet, pulls meat from the freezer first, hides stocked pantry staples, and estimates the spend.
- **Double batches**: "×2" on any recipe in This week doubles its meals and its shopping list.
- **Leftovers**: "Made it" adds the recipe to In the fridge and freezer, with an eat-by date from its storage notes. "Froze it" extends that to the freezer date.
- **Stock-up alerts**: set a target price per pound for each freezer meat in Pantry. When the weekly prices beat it, Pantry and Shopping say where.
- **Your own recipes**: Recipes, then "Add a recipe". Paste a TikTok or Instagram link (saved as the source), then paste the caption or add screenshots. Screenshots are read on the phone with Tesseract.js. Ingredients are matched to the app's list for macros and shopping, and you can fix any match. Saved per phone and copied with "Send our data". Code: `own.js`.
- **Offline**: `sw.js` caches the app and data, so the list works in the store with no signal.
- **Recipes** opens on a meal dropdown (Breakfast, Lunch, Snack, Dinner) with food-type chips for protein, flavor, and how it's cooked. Every recipe has a **Make this** button that adds it to My list.
- Navigation is a bottom tab bar: Recipes, Shopping, My list (badge shows how many recipes), Pantry, Settings.
- Ratings, notes, pantry, freezer counts, and the plan are saved on each phone. Use **More → Send my data to another phone** to sync.

## Adding or editing recipes

Recipes live in `tools/recipes_*.py` (snacks in `tools/recipes_snack.py`, with their photos and extra ingredients); serving sizes and photos in `tools/servings.py`, and ingredients (with macros and prices) in `tools/ingredients.py`. After editing, run:

```
python3 tools/build.py
```

That rebuilds `data/recipes.json` and prints protein per portion so you can sanity-check it.

Each recipe is an original write-up inspired by a well-reviewed source, which is linked on the recipe page. Macros and prices are estimates.
