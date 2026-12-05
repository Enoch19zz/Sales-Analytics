# Retail dataset exploration

## Source

The local workbook is `data/raw/Online Retail.xlsx` from the [UCI Online Retail dataset](https://archive.ics.uci.edu/dataset/352/online%2Bretail), published by Daqing Chen under CC BY 4.0. It covers transactions from December 2010 through December 2011. Daily, monthly, and selected period comparisons are possible with this date range.

## What one row represents

The first three data rows share invoice number `536365` and have different product codes (`85123A`, `71053`, and `84406B`). Each row represents an invoice line item. These three rows belong to one order.

## Cancellation and discount example

UCI documents a leading `C` in the invoice number as a cancellation indicator. The first such row found in the workbook was Excel row 143.

| Invoice | Description | Quantity | Unit price | Line amount |
| --- | --- | ---: | ---: | ---: |
| C536379 | Discount | −1 | £27.50 | −£27.50 |

The line amount is quantity multiplied by unit price. Under the proposed dashboard rules, this signed amount reduces net sales by £27.50 on the adjustment date. The invoice adds zero to orders placed. The description is a reason to inspect different types of adjustment before defining product-level metrics.

## Bad-debt rule for net sales

Sum the signed line amounts after excluding every row whose trimmed, case-insensitive description is `Adjust bad debt`. The workbook contains three such entries: `A563185` (£11,062.06), `A563186` (−£11,062.06), and `A563187` (−£11,062.06). All three remain in the working data.

The verified total rises from £9,747,747.93 to **£9,758,809.99** under this rule. The £27.50 discount on `C536379` still reduces net sales.

## Orders placed

Count each distinct non-cancellation invoice once if it has at least one line with a positive quantity and a positive unit price after excluding `Adjust bad debt` lines. Zero-price lines on the same invoice do not affect its eligibility.

The verified count is **19,959 orders**. The preliminary count of 22,064 non-cancellation invoices included 2,102 zero-price-only invoices and three bad-debt invoices. For example, invoice `537432` records damages at zero price, and invoice `A563185` records a positive bad-debt adjustment.

## Git check

Run these from the repository root to reproduce the check.

```sh
git check-ignore -v -- "data/raw/Online Retail.xlsx"
git status --short --untracked-files=all -- "data/raw/Online Retail.xlsx"
```

The repository ignores the raw workbook and generated CSVs through `/data/raw/` and `/data/cleaned/` in `.gitignore`. Use the UCI download link above to get the source workbook.

## Cleaned exports for PostgreSQL

From the repository root, run `~/anaconda3/bin/python3 -m pipeline.wrangle_data --output-dir data/cleaned`. The script validates required fields, trims text, uppercases stock codes, and keeps Excel row numbers. Missing values are blank in the UTF-8 CSVs.

| File | Grain and use |
| --- | --- |
| `transactions.csv` | One row per source invoice line, with signed GBP amounts and flags for net sales, paid orders, cancellations, and merchandise. Exact repeats are flagged after normalization and retained because the workbook lacks line-item IDs. |
| `products.csv` | One row per merchandise stock code. The display name is the most frequent nonblank description on paid merchandise lines, with alphabetical tie-breaking. The stock code is the fallback. |
| `customers.csv` | One row per known customer ID. The first observed paid purchase can be blank for customers with no qualifying purchase. |

**Gross units sold** sums positive quantities on paid merchandise lines. Cancellations, zero-price stock movements, and the identified sample, voucher, discount, postage, and accounting codes contribute zero units. This is a workbook-specific code list. Alphanumeric merchandise codes are eligible.

**Customer metrics** require a known customer ID. Lines with missing IDs remain eligible for overall sales and order metrics. Use the first observed paid purchase to classify customers within the workbook's coverage. Purchases before the workbook starts are unknown.

The next phase is importing these CSVs into PostgreSQL and reconciling the imported totals against the script.
