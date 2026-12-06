BEGIN;

CREATE TABLE customers (
    customer_id text PRIMARY KEY,
    first_observed_purchase_at timestamp without time zone
);

CREATE TABLE products (
    stock_code text PRIMARY KEY,
    product_description text NOT NULL
);

CREATE TABLE transactions (
    -- Excel row number is unique within this workbook.
    source_row integer PRIMARY KEY,
    invoice_no text NOT NULL,
    -- Discounts and fees can have codes outside the merchandise catalog.
    stock_code text NOT NULL,
    description text,
    quantity integer NOT NULL,
    invoice_date timestamp without time zone NOT NULL,
    unit_price numeric NOT NULL,
    customer_id text REFERENCES customers (customer_id),
    country text,
    is_cancellation boolean NOT NULL,
    line_amount numeric(14, 2) NOT NULL,
    is_merchandise boolean NOT NULL,
    is_exact_repeat boolean NOT NULL,
    counts_toward_net_sales boolean NOT NULL,
    is_paid_order_line boolean NOT NULL,
    gross_units_sold integer NOT NULL CHECK (gross_units_sold >= 0)
);

COMMIT;
