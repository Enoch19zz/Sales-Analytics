SELECT
    products.stock_code,
    products.product_description,
    sum(transactions.gross_units_sold) AS gross_units_sold
FROM transactions
JOIN products ON products.stock_code = transactions.stock_code
WHERE transactions.gross_units_sold > 0
GROUP BY products.stock_code, products.product_description
ORDER BY gross_units_sold DESC, products.stock_code
LIMIT 10;
