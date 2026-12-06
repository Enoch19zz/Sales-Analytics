SELECT
    transactions.source_row,
    transactions.invoice_no,
    transactions.invoice_date::date AS purchase_date,
    transactions.stock_code,
    coalesce(products.product_description, transactions.description, transactions.stock_code)
        AS product_description,
    transactions.gross_units_sold AS quantity,
    transactions.unit_price,
    transactions.line_amount
FROM transactions
LEFT JOIN products ON products.stock_code = transactions.stock_code
WHERE transactions.customer_id = %s
  AND transactions.gross_units_sold > 0
ORDER BY transactions.invoice_date DESC, transactions.invoice_no, transactions.source_row;
