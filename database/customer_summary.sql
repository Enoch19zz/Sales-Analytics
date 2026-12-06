SELECT
    customer_id,
    count(DISTINCT invoice_no) FILTER (WHERE is_paid_order_line) AS orders_placed,
    coalesce(sum(line_amount) FILTER (WHERE counts_toward_net_sales), 0) AS net_sales_gbp
FROM transactions
WHERE customer_id IS NOT NULL
GROUP BY customer_id
ORDER BY customer_id;
