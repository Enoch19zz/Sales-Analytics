SELECT
    date_trunc('month', invoice_date)::date AS month,
    coalesce(sum(line_amount) FILTER (WHERE counts_toward_net_sales), 0) AS net_sales_gbp,
    count(DISTINCT invoice_no) FILTER (WHERE is_paid_order_line) AS orders_placed
FROM transactions
GROUP BY 1
ORDER BY 1;
