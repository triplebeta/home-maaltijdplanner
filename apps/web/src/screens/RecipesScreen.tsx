import { useState } from "react";
import { api, Overview, Recipe, RecipeDraft } from "../api";
import { EmergencyChoice } from "./EmergencyChoice";
import type { Run } from "../App";
import { Stars } from "./Stars";

const EMPTY_DRAFT: RecipeDraft = { name: "", minutes: 30, vegetarian: false, note: "", ingredients: [] };

export function RecipesScreen({ overview, run }: { overview: Overview; run: Run }) {
  const [editing, setEditing] = useState<Recipe | "new" | null>(null);
  const [filter, setFilter] = useState("");
  const shown = overview.recipes.filter((recipe) => recipe.name.toLowerCase().includes(filter.toLowerCase()));

  if (editing) {
    return (
      <RecipeForm
        recipe={editing === "new" ? null : editing}
        onCancel={() => setEditing(null)}
        onSave={(draft, recipeId) => run(() => api.saveRecipe(draft, recipeId)).then(() => setEditing(null))}
      />
    );
  }

  return (
    <section>
      <h2>Recepten</h2>
      <button className="primary active wide" onClick={() => setEditing("new")}>Nieuw recept</button>
      <label className="filter">
        Zoeken
        <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} />
      </label>
      {shown.map((recipe) => (
        <article key={recipe.id} className="card compact">
          <div>
            <strong>{recipe.name}</strong>
            <p className="muted">
              {recipe.minutes} min{recipe.vegetarian ? " · vega" : ""} · {recipe.ingredients.map((ingredient) => ingredient.item).join(", ") || "geen ingrediënten"}
            </p>
            <Stars overview={overview} meal={recipe} run={run} />
            <EmergencyChoice recipe={recipe} run={run} />
          </div>
          <button className="ghost" onClick={() => setEditing(recipe)}>Wijzig</button>
        </article>
      ))}
    </section>
  );
}

function RecipeForm({
  recipe,
  onCancel,
  onSave,
}: {
  recipe: Recipe | null;
  onCancel: () => void;
  onSave: (draft: RecipeDraft, recipeId?: string) => void;
}) {
  const [draft, setDraft] = useState<RecipeDraft>(
    recipe
      ? { name: recipe.name, minutes: recipe.minutes, vegetarian: recipe.vegetarian, note: recipe.note, ingredients: [] }
      : EMPTY_DRAFT,
  );
  const [ingredientText, setIngredientText] = useState(recipe?.ingredients.map((ingredient) => ingredient.item).join("\n") ?? "");

  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        const ingredients = ingredientText.split("\n").map((line) => line.trim()).filter(Boolean);
        onSave({ ...draft, ingredients }, recipe?.id);
      }}
    >
      <h2>{recipe ? "Recept wijzigen" : "Nieuw recept"}</h2>
      <label>
        Naam
        <input required minLength={2} maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </label>
      <label>
        Ingrediënten, één per regel
        <textarea
          rows={7}
          value={ingredientText}
          placeholder={"400 g spliterwten\n1 rookworst\n2 uien"}
          onChange={(event) => setIngredientText(event.target.value)}
        />
      </label>
      <label>
        Bereidingstijd in minuten
        <input type="number" min={0} max={600} value={draft.minutes} onChange={(event) => setDraft({ ...draft, minutes: Number(event.target.value) })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={draft.vegetarian} onChange={(event) => setDraft({ ...draft, vegetarian: event.target.checked })} />
        Vegetarisch
      </label>
      <label>
        Notitie
        <input maxLength={300} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
      </label>
      <div className="vote-row">
        <button type="button" className="ghost" onClick={onCancel}>Annuleren</button>
        <button type="submit" className="primary">Opslaan</button>
      </div>
    </form>
  );
}
