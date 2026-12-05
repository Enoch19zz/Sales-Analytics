"""Report transaction data quality and render audit charts."""

from pathlib import Path

import pandas as pd


EXAMPLE_COLUMNS = ["invoice_no", "stock_code", "description", "quantity", "unit_price"]


def report_exact_repeats(transactions: pd.DataFrame, signed_total: float) -> None:
    cancellations = transactions["is_cancellation"]
    # Show what dropping repeats would change while keeping them in the export.
    repeated = transactions["is_exact_repeat"]
    deduplicated_total = transactions.loc[~repeated, "line_amount"].sum()
    print("\nExact repeat analysis:")
    print(f"Extra copies across all source fields: {repeated.sum():,}")
    print(f"Signed line total with all rows: £{signed_total:,.2f}")
    print(f"Signed line total with extra copies excluded: £{deduplicated_total:,.2f}")
    print(f"Change if extra copies were excluded: £{deduplicated_total - signed_total:+,.2f}")
    deduplicated_invoices = transactions.loc[~repeated & ~cancellations.fillna(True), "invoice_no"]
    print(f"Distinct non-cancellation invoices with extra copies excluded: {deduplicated_invoices.nunique():,}")

def audit_transactions(transactions: pd.DataFrame, source_columns: list[str]) -> pd.DataFrame:
    """Print counts and examples of unusual quantities and prices."""
    cancellations = transactions["is_cancellation"]
    # A negative quantity on a cancellation can be a normal refund or adjustment.
    invoice_types = {
        "Other invoices": cancellations.eq(False),
        "C-prefixed invoices": cancellations.eq(True),
        "Missing invoice number": cancellations.isna(),
    }
    counts = {}
    for column in ("quantity", "unit_price"):
        values = transactions[column]
        for case, matches in (
            ("missing", values.isna()),
            ("zero", values.eq(0)),
            ("negative", values.lt(0)),
        ):
            label = f"{column} {case}"
            counts[label] = {}
            for invoice_type, invoice_matches in invoice_types.items():
                rows = transactions.loc[matches & invoice_matches, EXAMPLE_COLUMNS]
                counts[label][invoice_type] = len(rows)
                if len(rows):
                    print(f"\n{label} · {invoice_type} (up to 3 distinct examples)")
                    print(rows.drop_duplicates().head(3).to_string(index=False))

    audit = pd.DataFrame.from_dict(counts, orient="index")
    print("\nQuantity and price checks (invoice lines):")
    print(audit.to_string())
    print("\nMissing fields (invoice lines):")
    print(transactions.isna().sum()[source_columns].to_string())

    descriptions = transactions.groupby("stock_code")["description"].nunique()
    multiple = descriptions[descriptions.gt(1)].sort_values(ascending=False, kind="stable")
    print(f"\nStock codes with multiple descriptions: {len(multiple):,}")
    if len(multiple):
        print(multiple.head().to_string())
    return audit


def save_audit_chart(audit: pd.DataFrame, output_dir: Path) -> None:
    """Save one chart for quantity and one for unit price."""
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.figure import Figure

    output_dir.mkdir(parents=True, exist_ok=True)
    for field in ("quantity", "unit_price"):
        counts = audit.loc[audit.index.str.startswith(f"{field} ")].copy()
        counts.index = counts.index.str.split().str[-1].str.title()
        figure = Figure(figsize=(9, 4), layout="constrained")
        FigureCanvasAgg(figure)
        axes = figure.subplots()
        counts.plot.barh(ax=axes, color=["#24637a", "#a95122", "#696d76"], width=0.8)
        for bars in axes.containers:
            axes.bar_label(bars, labels=[f"{bar.get_width():,.0f}" if bar.get_width() else "" for bar in bars], padding=3)
        axes.set_title(f"{field.replace('_', ' ').capitalize()} checks")
        axes.set_xlabel("Number of invoice lines")
        axes.invert_yaxis()
        axes.set_xlim(0, max(1, counts.to_numpy().max() * 1.2))
        axes.legend(loc="upper right")
        path = output_dir / f"{field}_audit.png"
        figure.savefig(path, dpi=160)
        print(f"Saved {path}")
