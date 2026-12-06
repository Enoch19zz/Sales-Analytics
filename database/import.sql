\set ON_ERROR_STOP on

BEGIN;

-- Replace the previous snapshot so rerunning the import cannot duplicate rows.
TRUNCATE TABLE transactions, products, customers;

\copy customers (customer_id, first_observed_purchase_at) FROM 'data/cleaned/customers.csv' WITH (FORMAT csv, HEADER MATCH, ENCODING 'UTF8')
\copy products (stock_code, product_description) FROM 'data/cleaned/products.csv' WITH (FORMAT csv, HEADER MATCH, ENCODING 'UTF8')
\copy transactions (source_row, invoice_no, stock_code, description, quantity, invoice_date, unit_price, customer_id, country, is_cancellation, line_amount, is_merchandise, is_exact_repeat, counts_toward_net_sales, is_paid_order_line, gross_units_sold) FROM 'data/cleaned/transactions.csv' WITH (FORMAT csv, HEADER MATCH, ENCODING 'UTF8')

SELECT
    count(*) AS invoice_lines,
    count(DISTINCT invoice_no) FILTER (WHERE is_paid_order_line) AS orders_placed,
    sum(line_amount) FILTER (WHERE counts_toward_net_sales) AS net_sales_gbp,
    sum(gross_units_sold) AS gross_units_sold
FROM transactions;

COMMIT;
