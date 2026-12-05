import { dayLabel, euro, Overview } from "../api";

function pillClass(neededOn: string | null, today: string): string {
  if (neededOn === null) return "pill stock";
  if (neededOn <= today) return "pill today";
  return "pill";
}

export function ShoppingScreen({ overview }: { overview: Overview }) {
  const total = overview.shopping.reduce((sum, store) => sum + store.estimatedTotalEuro, 0);
  if (overview.shopping.length === 0) {
    return <p className="empty">Niets te halen. Kies eerst samen een maaltijd.</p>;
  }
  return (
    <section>
      <h2>Boodschappen</h2>
      <p className="muted">Gekozen maaltijden en noodvoorraad tot en met volgende week. Geschat totaal {euro(total)}.</p>
      {overview.shopping.map((store) => (
        <article key={store.store} className="card">
          <h3>
            {store.store} <span className="muted">{euro(store.estimatedTotalEuro)}</span>
          </h3>
          <ul className="lines">
            {store.lines.map((line, position) => (
              <li key={`${line.item}-${position}`}>
                <span>
                  <span className={pillClass(line.neededOn, overview.today)}>
                    {line.neededOn ? dayLabel(line.neededOn, overview.today) : "Noodvoorraad"}
                  </span>
                  {line.item}
                  <small>
                    {line.neededOn
                      ? `${line.reason} · houdbaar tot minimaal ${new Date(`${line.neededOn}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "long" })}`
                      : "Kies de langste houdbaarheid"}
                  </small>
                </span>
                <span>{line.estimatedEuro > 0 ? euro(line.estimatedEuro) : ""}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
