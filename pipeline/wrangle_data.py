"""Clean and inspect the UCI Online Retail workbook."""

import argparse
from pathlib import Path
from tempfile import NamedTemporaryFile

import pandas as pd

from .audit_data import audit_transactions, report_exact_repeats, save_audit_chart


DEFAULT_INPUT = Path(__file__).resolve().parents[1] / "data/raw/Online Retail.xlsx"
NON_MERCHANDISE_CODES = {
    "AMAZONFEE", "B", "BANK CHARGES", "C2", "CRUK", "D", "DOT", "M", "POST", "S",
}
COLUMNS = {
    "InvoiceNo": "invoice_no",
    "StockCode": "stock_code",
    "Description": "description",
    "Quantity": "quantity",
    "InvoiceDate": "invoice_date",
    "UnitPrice": "unit_price",
    "CustomerID": "customer_id",
    "Country": "country",
}


def wrangle_workbook(workbook: Path) -> pd.DataFrame:
    """Read the workbook and calculate each line's signed amount."""
    # Read IDs as text so codes like C536379 and 85123A keep their letters.
    transactions = pd.read_excel(
        workbook,
        engine="openpyxl",
        dtype={"InvoiceNo": "string", "StockCode": "string", "CustomerID": "string"},
    )
    missing_columns = COLUMNS.keys() - set(transactions.columns)
    if missing_columns:
        raise ValueError(f"Missing required columns: {', '.join(sorted(missing_columns))}")

    transactions = transactions[list(COLUMNS)].rename(columns=COLUMNS)
    for column in ("invoice_no", "stock_code", "description", "customer_id", "country"):
        transactions[column] = transactions[column].astype("string").str.strip().replace("", pd.NA)

    transactions["invoice_date"] = pd.to_datetime(transactions["invoice_date"], errors="raise")
    for column in ("quantity", "unit_price"):
        transactions[column] = pd.to_numeric(transactions[column], errors="raise")

    required = ["invoice_no", "stock_code", "invoice_date", "quantity", "unit_price"]
    incomplete = transactions[required].isna().any(axis=1)
    amounts = transactions[["quantity", "unit_price"]]
    invalid_numeric = amounts.isin([float("inf"), float("-inf")]).any(axis=1)
    fractional_quantity = transactions["quantity"].mod(1).ne(0)
    invalid = incomplete | invalid_numeric | fractional_quantity
    if invalid.any():
        raise ValueError(f"Invalid required transaction fields on {invalid.sum():,} rows")
    transactions["quantity"] = transactions["quantity"].astype("int64")
    transactions["stock_code"] = transactions["stock_code"].str.upper()
    transactions["is_cancellation"] = (
        transactions["invoice_no"].str.upper().str.startswith("C")
    )
    transactions["line_amount"] = (
        transactions["quantity"] * transactions["unit_price"]
    ).round(2)
    return transactions


def add_metric_fields(transactions: pd.DataFrame) -> pd.DataFrame:
    """Keep the Excel row number and mark which lines count toward each metric."""
    lines = transactions.copy()
    # Row 1 is the header, so the first transaction is at Excel row 2.
    lines.insert(0, "source_row", lines.index + 2)
    code = lines["stock_code"]
    lines["is_merchandise"] = ~(
        code.isin(NON_MERCHANDISE_CODES) | code.str.startswith("GIFT_")
    )
    # Without line-item IDs, two identical rows could be separate purchases.
    lines["is_exact_repeat"] = lines.duplicated(subset=list(COLUMNS.values()))
    bad_debt = lines["description"].str.casefold().eq("adjust bad debt").fillna(False)
    lines["counts_toward_net_sales"] = ~bad_debt
    lines["is_paid_order_line"] = lines["counts_toward_net_sales"] & paid_line_mask(lines)
    # Gross units count paid merchandise purchases. Returns still affect net sales.
    lines["gross_units_sold"] = lines["quantity"].where(
        lines["is_merchandise"] & lines["is_paid_order_line"], 0
    )
    return lines


def paid_line_mask(sales_lines: pd.DataFrame) -> pd.Series:
    return (
        sales_lines["is_cancellation"].eq(False)
        & sales_lines["quantity"].gt(0)
        & sales_lines["unit_price"].gt(0)
    )


def paid_invoice_numbers(sales_lines: pd.DataFrame) -> pd.Index:
    """List paid invoice numbers once each."""
    return pd.Index(sales_lines.loc[paid_line_mask(sales_lines), "invoice_no"].drop_duplicates())


def product_catalog(lines: pd.DataFrame) -> pd.DataFrame:
    """Use the most common name on paid product lines."""
    sold = lines.loc[lines["gross_units_sold"].gt(0), ["stock_code", "description"]]
    names = sold.groupby(["stock_code", "description"]).size().rename("frequency").reset_index()
    # Break ties alphabetically so the same workbook always gives the same name.
    names = names.sort_values(["frequency", "description"], ascending=[False, True])
    names = names.drop_duplicates("stock_code").set_index("stock_code")["description"]
    codes = lines.loc[lines["is_merchandise"], "stock_code"].drop_duplicates().sort_values()
    products = pd.DataFrame({"stock_code": codes})
    products["product_description"] = products["stock_code"].map(names).fillna(products["stock_code"])
    return products


def customer_catalog(lines: pd.DataFrame) -> pd.DataFrame:
    """Record the first paid purchase seen for each customer."""
    paid_lines = lines.loc[lines["is_paid_order_line"]]
    first_purchase = paid_lines.groupby("customer_id")["invoice_date"].min()
    ids = lines["customer_id"].dropna().drop_duplicates().sort_values()
    customers = pd.DataFrame({"customer_id": ids})
    customers["first_observed_purchase_at"] = customers["customer_id"].map(first_purchase)
    return customers


def export_clean_data(lines: pd.DataFrame, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    exports = {
        "transactions.csv": lines,
        "products.csv": product_catalog(lines),
        "customers.csv": customer_catalog(lines),
    }
    for name, frame in exports.items():
        path = output_dir / name
        with NamedTemporaryFile(dir=output_dir, delete=False) as handle:
            temporary = Path(handle.name)
        try:
            frame.to_csv(temporary, index=False, encoding="utf-8")
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
        print(f"Exported {len(frame):,} rows to {path}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="Source Excel workbook")
    parser.add_argument("--charts-dir", type=Path, help="Directory for audit PNGs (requires Matplotlib)")
    parser.add_argument("--output-dir", type=Path, help="Directory for cleaned CSV exports")
    args = parser.parse_args()
    transactions = add_metric_fields(wrangle_workbook(args.input))

    print(f"Invoice lines: {len(transactions):,}")
    print(f"Lines without a customer ID: {transactions['customer_id'].isna().sum():,}")
    cancellations = transactions["is_cancellation"]
    print(f"C-prefixed invoice lines: {cancellations.sum():,}")
    sale_invoices = transactions.loc[~cancellations.fillna(True), "invoice_no"]
    print(f"Distinct non-cancellation invoices: {sale_invoices.nunique():,}")

    signed_total = transactions["line_amount"].sum()
    report_exact_repeats(transactions, signed_total)

    bad_debt = ~transactions["counts_toward_net_sales"]
    net_sales_lines = transactions.loc[~bad_debt]
    net_sales = net_sales_lines["line_amount"].sum()
    excluded_amount = transactions.loc[bad_debt, "line_amount"].sum()
    print("\nProvisional net sales:")
    print(f"Signed line total before exclusion: £{signed_total:,.2f}")
    print(f"Bad-debt lines excluded: {bad_debt.sum():,}")
    print(f"Net sales after exclusion: £{net_sales:,.2f}")
    print(f"Change from exclusion: {-excluded_amount:+,.2f} GBP")
    orders = len(paid_invoice_numbers(net_sales_lines))
    print(f"Orders placed (distinct paid invoices): {orders:,}")
    print(f"Gross merchandise units sold: {transactions['gross_units_sold'].sum():,}")

    example_columns = ["invoice_no", "description", "line_amount"]
    if bad_debt.any():
        print("\nExcluded bad-debt examples:")
        print(transactions.loc[bad_debt, example_columns].head(3).to_string(index=False))
    discount = net_sales_lines.loc[net_sales_lines["invoice_no"].eq("C536379"), example_columns]
    if not discount.empty:
        print("\nIncluded discount example:")
        print(discount.to_string(index=False))

    columns = ["invoice_no", "description", "quantity", "unit_price", "line_amount"]
    print("\nFirst cancellation or adjustment:")
    print(transactions.loc[cancellations, columns].head(1).to_string(index=False))
    audit = audit_transactions(transactions, list(COLUMNS.values()))
    if args.charts_dir is not None:
        save_audit_chart(audit, args.charts_dir)
    if args.output_dir is not None:
        export_clean_data(transactions, args.output_dir)


if __name__ == "__main__":
    main()
