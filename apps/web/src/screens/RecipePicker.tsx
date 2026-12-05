import { useState } from "react";
import { Recipe } from "../api";

const MAX_SUGGESTIONS = 6;

/** Text field that suggests existing recipes while typing. */
export function RecipePicker({ label, recipes, onPick }: { label: string; recipes: Recipe[]; onPick: (recipe: Recipe) => void }) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const suggestions =
    words.length === 0
      ? []
      : recipes.filter((recipe) => words.every((word) => recipe.name.toLowerCase().includes(word))).slice(0, MAX_SUGGESTIONS);

  return (
    <div className="picker">
      <label>
        {label}
        <input
          type="search"
          value={query}
          placeholder="Typ een deel van de naam, bijv. soep"
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {words.length > 0 && (
        <ul className="suggestions">
          {suggestions.map((recipe) => (
            <li key={recipe.id}>
              <button
                onClick={() => {
                  onPick(recipe);
                  setQuery("");
                }}
              >
                {recipe.name}
                <small>{recipe.minutes} min{recipe.vegetarian ? " · vega" : ""}</small>
              </button>
            </li>
          ))}
          {suggestions.length === 0 && <li className="muted">Geen recept gevonden. Leg het vast bij Recepten.</li>}
        </ul>
      )}
    </div>
  );
}
