import { useEffect, useState } from "react";
import { api, Overview, StockTarget } from "../api";
import type { Run } from "../App";

type StockRow = Overview["emergency"]["stock"][number];

function formatDate(date: string | null): string {
  if (!date) return "nog nooit";
  return new Date(`${date}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });
}

/** Stock overview; for the member who manages the stock it doubles as the monthly counting checklist. */
export function StockCount({
  overview,
  run,
  counting,
  setCounting,
}: {
  overview: Overview;
  run: Run;
  counting: boolean;
  setCounting: (counting: boolean) => void;
}) {
  const { stockCount, emergency, pantry, today } = overview;
  const total = emergency.stock.length + pantry.length;
  const checkedToday =
    emergency.stock.filter((item) => item.verifiedOn === today).length +
    pantry.filter((item) => item.verifiedOn === today).length;

  if (!counting) {
    return (
      <>
        <h3>Voorraadtelling</h3>
        <div className={`card ${stockCount.due ? "status bad" : ""}`}>
          <p>Laatste volledige telling: {formatDate(stockCount.lastFullCountOn)}</p>
          <button className="primary active wide" onClick={() => setCounting(true)}>Voorraad tellen</button>
        </div>
        <h3>Noodvoorraad</h3>
        <article className="card">
          <ul className="lines">
            {emergency.stock.map((item) => (
              <li key={item.id}>
                <span>
                  {item.name}
                  <small>{item.bestBefore ? `houdbaar tot ${formatDate(item.bestBefore)}` : "geen datum"}</small>
                </span>
                <span className={item.shortfall > 0 ? "missing" : "ok"}>
                  {item.currentQuantity} / {item.targetQuantity} {item.unit}
                </span>
              </li>
            ))}
          </ul>
        </article>
        <h3>Voorraadkast</h3>
        <article className="card">
          <p className="missing">
            {pantry.some((item) => !item.inStock)
              ? `Niet in huis: ${pantry.filter((item) => !item.inStock).map((item) => item.name).join(", ")}`
              : ""}
          </p>
          <p className="muted">In huis: {pantry.filter((item) => item.inStock).map((item) => item.name).join(", ") || "niets"}</p>
        </article>
      </>
    );
  }

  return (
    <>
      <div className="count-header">
        <div>
          <h3>Voorraad tellen</h3>
          <p className="muted">{checkedToday} van {total} gecontroleerd. Alles wordt direct opgeslagen.</p>
        </div>
        <button className="ghost" onClick={() => setCounting(false)}>Klaar</button>
      </div>
      <progress max={total} value={checkedToday} />

      <h3>Noodvoorraad</h3>
      {emergency.stock.map((item) => (
        <CountRow key={item.id} item={item} today={today} run={run} />
      ))}

      <TargetForm
        title="Product toevoegen aan de noodvoorraad"
        submitLabel="Toevoegen"
        initial={{ name: "", unit: "", targetQuantity: 1 }}
        units={[...new Set(emergency.stock.map((item) => item.unit))]}
        onSubmit={(target) => run(() => api.addStockItem(target))}
        resetAfterSubmit
      />

      <h3>Voorraadkast: is het in huis?</h3>
      <article className="card">
        {pantry.map((item) => (
          <div key={item.id} className="pantry-row">
            <span className={item.verifiedOn === today ? "checked" : ""}>{item.name}</span>
            <div className="toggle">
              <button className={item.inStock && item.verifiedOn === today ? "on" : ""} onClick={() => run(() => api.setPantryItem(item.id, true))}>Ja</button>
              <button className={!item.inStock ? "off" : ""} onClick={() => run(() => api.setPantryItem(item.id, false))}>Nee</button>
            </div>
          </div>
        ))}
      </article>
      <button className="primary active wide" onClick={() => setCounting(false)}>Klaar met tellen</button>
    </>
  );
}

function CountRow({ item, today, run }: { item: StockRow; today: string; run: Run }) {
  const [quantityText, setQuantityText] = useState(String(item.currentQuantity));
  useEffect(() => setQuantityText(String(item.currentQuantity)), [item.currentQuantity]);
  const [editingTarget, setEditingTarget] = useState(false);
  const checked = item.verifiedOn === today;
  const save = (quantity: number, bestBefore: string | null) =>
    run(() => api.verifyStock(item.id, Math.max(0, Math.round(quantity * 100) / 100), bestBefore));
  const commitTypedQuantity = () => {
    const typed = Number(quantityText.replace(",", "."));
    if (Number.isFinite(typed) && typed !== item.currentQuantity) void save(typed, item.bestBefore);
    else setQuantityText(String(item.currentQuantity));
  };

  return (
    <article className={`card count-row ${checked ? "decided" : ""}`}>
      <div className="count-title">
        <strong>{item.name}</strong>
        <button className={`link target ${item.shortfall > 0 ? "missing" : "ok"}`} onClick={() => setEditingTarget((open) => !open)}>
          minimaal {item.targetQuantity} {item.unit}
        </button>
      </div>
      {editingTarget && (
        <TargetForm
          title="Minimum wijzigen"
          submitLabel="Opslaan"
          initial={{ name: item.name, unit: item.unit, targetQuantity: item.targetQuantity }}
          units={[item.unit]}
          onSubmit={(target) => run(() => api.changeStockTarget(item.id, target)).then(() => setEditingTarget(false))}
        />
      )}
      {item.note && <p className="muted">{item.note}</p>}
      <div className="stepper">
        <button aria-label={`Minder ${item.name}`} onClick={() => save(item.currentQuantity - 1, item.bestBefore)}>−</button>
        <input
          aria-label={`Aantal ${item.name}`}
          inputMode="decimal"
          value={quantityText}
          onChange={(event) => setQuantityText(event.target.value)}
          onBlur={commitTypedQuantity}
        />
        <button aria-label={`Meer ${item.name}`} onClick={() => save(item.currentQuantity + 1, item.bestBefore)}>+</button>
      </div>
      <div className="count-footer">
        <label>
          Houdbaar tot
          <input type="date" value={item.bestBefore ?? ""} onChange={(event) => save(item.currentQuantity, event.target.value || null)} />
        </label>
        <button className={checked ? "primary active" : "primary"} onClick={() => save(item.currentQuantity, item.bestBefore)}>
          {checked ? "Klopt ✓" : "Klopt"}
        </button>
      </div>
    </article>
  );
}

/** Name, minimum quantity and free-text unit of an emergency stock product. */
function TargetForm({
  title,
  submitLabel,
  initial,
  units,
  onSubmit,
  resetAfterSubmit = false,
}: {
  title: string;
  submitLabel: string;
  initial: StockTarget;
  units: string[];
  onSubmit: (target: StockTarget) => Promise<void>;
  resetAfterSubmit?: boolean;
}) {
  const [name, setName] = useState(initial.name);
  const [unit, setUnit] = useState(initial.unit);
  const [quantity, setQuantity] = useState(String(initial.targetQuantity));
  const listId = `units-${initial.name || "new"}`;
  return (
    <form
      className="card target-form"
      onSubmit={(event) => {
        event.preventDefault();
        const targetQuantity = Number(quantity.replace(",", "."));
        if (!Number.isFinite(targetQuantity) || targetQuantity <= 0) return;
        void onSubmit({ name: name.trim(), unit: unit.trim(), targetQuantity }).then(() => {
          if (!resetAfterSubmit) return;
          setName("");
          setUnit("");
          setQuantity("1");
        });
      }}
    >
      <strong>{title}</strong>
      <label>
        Product
        <input required minLength={2} maxLength={80} value={name} placeholder="Bijv. kaarsen" onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="target-fields">
        <label>
          Minimaal in huis
          <input required inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <label>
          Eenheid
          <input required maxLength={20} list={listId} value={unit} placeholder="pak, doos, liter" onChange={(event) => setUnit(event.target.value)} />
          <datalist id={listId}>
            {units.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </label>
      </div>
      <button type="submit" className="primary wide">{submitLabel}</button>
    </form>
  );
}
