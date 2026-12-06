import os
from datetime import date
from pathlib import Path

import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel


SQL_DIR = Path(__file__).resolve().parents[1] / "database"
MONTHLY_SALES_SQL = (SQL_DIR / "monthly_sales.sql").read_text(encoding="utf-8")
TOP_PRODUCTS_SQL = (SQL_DIR / "top_products.sql").read_text(encoding="utf-8")
CUSTOMER_SUMMARY_SQL = (SQL_DIR / "customer_summary.sql").read_text(encoding="utf-8")
CUSTOMER_PURCHASES_SQL = (SQL_DIR / "customer_purchases.sql").read_text(encoding="utf-8")

app = FastAPI(title="Retail Sales Analytics")


@app.get("/", include_in_schema=False)
def home() -> RedirectResponse:
    return RedirectResponse(url="/docs")


class MonthlySales(BaseModel):
    month: date
    net_sales_gbp: str
    orders_placed: int


class TopProduct(BaseModel):
    stock_code: str
    product_description: str
    gross_units_sold: int


class CustomerSummary(BaseModel):
    customer_id: str
    orders_placed: int
    net_sales_gbp: str


class CustomerPurchase(BaseModel):
    source_row: int
    invoice_no: str
    purchase_date: date
    stock_code: str
    product_description: str
    quantity: int
    unit_price_gbp: str
    line_amount_gbp: str


def fetch_rows(query: str, parameters: tuple[str, ...] | None = None) -> list[tuple]:
    database_url = os.getenv("DATABASE_URL", "dbname=sales_analytics")
    try:
        with psycopg.connect(database_url, connect_timeout=5) as connection:
            return connection.execute(query, parameters).fetchall()
    except psycopg.OperationalError as error:
        raise HTTPException(status_code=503, detail="Database unavailable") from error


@app.get("/sales/monthly")
def monthly_sales() -> list[MonthlySales]:
    return [
        MonthlySales(month=month, net_sales_gbp=f"{net_sales:.2f}", orders_placed=orders)
        for month, net_sales, orders in fetch_rows(MONTHLY_SALES_SQL)
    ]


@app.get("/products/top")
def top_products() -> list[TopProduct]:
    return [
        TopProduct(stock_code=code, product_description=description, gross_units_sold=units)
        for code, description, units in fetch_rows(TOP_PRODUCTS_SQL)
    ]


@app.get("/customers/summary")
def customer_summary() -> list[CustomerSummary]:
    return [
        CustomerSummary(customer_id=customer_id, orders_placed=orders, net_sales_gbp=f"{net_sales:.2f}")
        for customer_id, orders, net_sales in fetch_rows(CUSTOMER_SUMMARY_SQL)
    ]


@app.get("/customers/{customer_id}/purchases")
def customer_purchases(customer_id: str) -> list[CustomerPurchase]:
    return [
        CustomerPurchase(
            source_row=source_row,
            invoice_no=invoice_no,
            purchase_date=purchase_date,
            stock_code=stock_code,
            product_description=description,
            quantity=quantity,
            unit_price_gbp=format(unit_price.normalize(), "f"),
            line_amount_gbp=f"{line_amount:.2f}",
        )
        for source_row, invoice_no, purchase_date, stock_code, description, quantity, unit_price, line_amount
        in fetch_rows(CUSTOMER_PURCHASES_SQL, (customer_id,))
    ]
