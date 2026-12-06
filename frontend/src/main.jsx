import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import './style.css'

const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
const compactCurrency = new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'GBP', notation: 'compact', maximumFractionDigits: 1,
})
const monthFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'short', year: '2-digit', timeZone: 'UTC',
})
const partialMonth = '2011-12-01'
const units = new Intl.NumberFormat('en-GB')
const compactUnits = new Intl.NumberFormat('en-GB', { notation: 'compact' })
const unitPrice = new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'GBP', maximumFractionDigits: 6,
})
const purchaseDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeZone: 'UTC',
})
const purchasesPerPage = 25
const customersPerPage = 20
const customerOrderFilters = {
  all: () => true,
  none: (orders) => orders === 0,
  one: (orders) => orders === 1,
  repeat: (orders) => orders >= 2,
}
const customerSorts = {
  netSales: (a, b) => a.netSales - b.netSales,
  orders: (a, b) => a.orders_placed - b.orders_placed,
  id: (a, b) => a.customer_id.localeCompare(b.customer_id, undefined, { numeric: true }),
}
const purchaseSorts = {
  date: (a, b) => a.purchase_date.localeCompare(b.purchase_date),
  invoice: (a, b) => a.invoice_no.localeCompare(b.invoice_no, undefined, { numeric: true }),
  product: (a, b) => a.product_description.localeCompare(b.product_description),
  quantity: (a, b) => a.quantity - b.quantity,
  price: (a, b) => Number(a.unit_price_gbp) - Number(b.unit_price_gbp),
  amount: (a, b) => Number(a.line_amount_gbp) - Number(b.line_amount_gbp),
}

function nextSort(previous, column, initialDirection) {
  const direction = previous.column === column
    ? (previous.direction === 'ascending' ? 'descending' : 'ascending')
    : initialDirection
  return { column, direction }
}

function SortHeader({ label, column, sort, onSort, numeric, initialDirection = 'ascending' }) {
  const direction = sort.column === column ? sort.direction : undefined
  return (
    <th scope="col" aria-sort={direction} className={numeric ? 'numeric' : undefined}>
      <button className="sort-header" type="button" onClick={() => onSort(column, initialDirection)}>
        {label} <span aria-hidden="true">{direction === 'ascending' ? '↑' : direction === 'descending' ? '↓' : '↕'}</span>
      </button>
    </th>
  )
}

function formatMonth(month) {
  const label = monthFormat.format(new Date(month))
  return month === partialMonth ? `${label}*` : label
}

function useApiRows(url) {
  const [result, setResult] = useState({ rows: null, error: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const request = new AbortController()

    async function loadRows() {
      try {
        const response = await fetch(url, { signal: request.signal })
        if (!response.ok) {
          if (!request.signal.aborted) {
            setResult({ rows: null, error: true, status: response.status })
          }
          return
        }
        const rows = await response.json()
        if (!Array.isArray(rows)) throw new Error('Expected a list of rows')
        if (!request.signal.aborted) setResult({ rows, error: false })
      } catch {
        if (!request.signal.aborted) setResult({ rows: null, error: true })
      }
    }

    loadRows()
    return () => request.abort()
  }, [url, attempt])

  function retry() {
    setResult({ rows: null, error: false })
    setAttempt((previous) => previous + 1)
  }

  return { ...result, retry }
}

function TopProducts() {
  const { rows, error, retry } = useApiRows('/api/products/top')
  const productNames = new Map(rows?.map(({ stock_code, product_description }) => [
    stock_code, product_description,
  ]))

  return (
    <section aria-labelledby="products-heading">
      <h2 id="products-heading">Top 10 products by gross units sold</h2>
      {error && (
        <div role="alert">
          <p>Couldn’t load top products. Check that the API is running.</p>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      )}
      {!error && rows === null && <p role="status">Loading top products…</p>}
      {rows?.length === 0 && <p>No product sales data available.</p>}
      {rows?.length > 0 && (
        <div className="product-chart-scroll">
          <div className="product-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} layout="vertical" margin={{ right: 20 }}>
                <CartesianGrid horizontal={false} stroke="#e0e7ed" />
                <XAxis type="number" tickFormatter={compactUnits.format} />
                <YAxis type="category" dataKey="stock_code" width={300} interval={0}
                  tickFormatter={(code) => productNames.get(code)} tick={{ fontSize: 12 }} />
                <Tooltip labelFormatter={(code) => productNames.get(code)}
                  formatter={(value) => [units.format(value), 'Gross units sold']} />
                <Bar dataKey="gross_units_sold" fill="#18665e" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  )
}

function CustomerTable({ customers, heading, sort, onSort }) {
  return (
    <div className="table-scroll">
      <table className="data-table" aria-labelledby={heading}>
        <thead>
          <tr>
            <SortHeader label="Customer ID" column="id" sort={sort} onSort={onSort} />
            <SortHeader label="Paid orders" column="orders" sort={sort} onSort={onSort}
              numeric initialDirection="descending" />
            <SortHeader label="Net sales" column="netSales" sort={sort} onSort={onSort}
              numeric initialDirection="descending" />
            <th scope="col">Purchase history</th>
          </tr>
        </thead>
        <tbody>
          {customers.map(({ customer_id, orders_placed, netSales }) => (
            <tr key={customer_id}>
              <th scope="row">
                <a href={`/customers/${encodeURIComponent(customer_id)}`}
                  aria-label={`View purchases for customer ${customer_id}`}>{customer_id}</a>
              </th>
              <td className="numeric">{units.format(orders_placed)}</td>
              <td className="numeric">{currency.format(netSales)}</td>
              <td><a href={`/customers/${encodeURIComponent(customer_id)}`}>View purchases</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CustomerPurchases({ customerId }) {
  const { rows, error, status, retry } = useApiRows(`/api/customers/${encodeURIComponent(customerId)}/purchases`)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sort, setSort] = useState({ column: 'date', direction: 'descending' })
  const query = search.trim().toLowerCase()
  const matches = (rows ?? []).filter((purchase) => (
    (!startDate || purchase.purchase_date >= startDate)
    && (!endDate || purchase.purchase_date <= endDate)
    && [purchase.product_description, purchase.stock_code, purchase.invoice_no]
      .some((value) => value.toLowerCase().includes(query))
  )).sort((a, b) => {
    const result = purchaseSorts[sort.column](a, b)
    return (sort.direction === 'ascending' ? result : -result) || a.source_row - b.source_row
  })
  const pageCount = Math.ceil(matches.length / purchasesPerPage)
  const purchases = matches.slice(page * purchasesPerPage, (page + 1) * purchasesPerPage)

  function sortPurchases(column, direction) {
    setSort((previous) => nextSort(previous, column, direction))
    setPage(0)
  }

  return (
    <>
      <p><a href="/customers">Back to customers</a></p>
      <h1 id="purchases-heading">Purchases by customer {customerId}</h1>
      <section aria-labelledby="purchases-heading">
      {error && (
        <div role="alert">
          <p>{status === 404
            ? 'The purchase history endpoint is missing. Restart FastAPI, then try again.'
            : 'Couldn’t load purchase history. Check that FastAPI and PostgreSQL are running.'}</p>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      )}
      {!error && rows === null && <p role="status">Loading purchases…</p>}
      {rows?.length === 0 && <p>No paid merchandise purchases found for this customer.</p>}
      {rows?.length > 0 && (
        <>
          <div className="customer-filters">
            <label>
              Product, stock code, or invoice
              <input type="search" value={search} onChange={(event) => {
                setSearch(event.target.value)
                setPage(0)
              }} />
            </label>
            <label>
              From date
              <input type="date" value={startDate} max={endDate || undefined} onChange={(event) => {
                setStartDate(event.target.value)
                setPage(0)
              }} />
            </label>
            <label>
              To date
              <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => {
                setEndDate(event.target.value)
                setPage(0)
              }} />
            </label>
          </div>
          <p role="status">{matches.length ? `${units.format(matches.length)} matching purchase lines` : 'No purchases match these filters.'}</p>
        </>
      )}
      {purchases.length > 0 && (
        <>
          <div className="table-scroll">
            <table className="data-table" aria-labelledby="purchases-heading">
              <thead>
                <tr>
                  <SortHeader label="Date" column="date" sort={sort} onSort={sortPurchases} initialDirection="descending" />
                  <SortHeader label="Invoice" column="invoice" sort={sort} onSort={sortPurchases} />
                  <SortHeader label="Product" column="product" sort={sort} onSort={sortPurchases} />
                  <SortHeader label="Quantity" column="quantity" sort={sort} onSort={sortPurchases} numeric initialDirection="descending" />
                  <SortHeader label="Unit price" column="price" sort={sort} onSort={sortPurchases} numeric initialDirection="descending" />
                  <SortHeader label="Line total" column="amount" sort={sort} onSort={sortPurchases} numeric initialDirection="descending" />
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => (
                  <tr key={purchase.source_row}>
                    <td>{purchaseDate.format(new Date(purchase.purchase_date))}</td>
                    <td>{purchase.invoice_no}</td>
                    <td>{purchase.product_description} <small>({purchase.stock_code})</small></td>
                    <td className="numeric">{units.format(purchase.quantity)}</td>
                    <td className="numeric">{unitPrice.format(Number(purchase.unit_price_gbp))}</td>
                    <td className="numeric">{currency.format(Number(purchase.line_amount_gbp))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <div className="pagination">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
              <span role="status">Page {page + 1} of {pageCount}</span>
              <button type="button" disabled={page === pageCount - 1} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
      </section>
    </>
  )
}

function CustomerOrderChart({ customers }) {
  const groups = [
    { label: '1 order', customers: 0 },
    { label: '2–4 orders', customers: 0 },
    { label: '5+ orders', customers: 0 },
  ]
  for (const { orders_placed } of customers) {
    if (orders_placed === 1) groups[0].customers += 1
    if (orders_placed >= 2 && orders_placed <= 4) groups[1].customers += 1
    if (orders_placed >= 5) groups[2].customers += 1
  }

  return (
    <section aria-labelledby="customer-orders-heading">
      <h2 id="customer-orders-heading">Customers by paid orders</h2>
      <p className="note">Full dataset. Includes known customers with at least one paid order.</p>
      <div className="chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={groups} margin={{ top: 12, right: 16 }}>
            <CartesianGrid vertical={false} stroke="#e0e7ed" />
            <XAxis dataKey="label" />
            <YAxis allowDecimals={false} tickFormatter={units.format} width={58} />
            <Tooltip formatter={(value) => [units.format(value), 'Customers']} />
            <Bar dataKey="customers" fill="#18665e" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function CustomersPage() {
  const { rows, error, retry } = useApiRows('/api/customers/summary')
  const [search, setSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState('all')
  const [sort, setSort] = useState({ column: 'netSales', direction: 'descending' })
  const [page, setPage] = useState(0)
  const customers = rows?.map((customer) => ({
    ...customer,
    netSales: Number(customer.net_sales_gbp),
  })) ?? []
  const query = search.trim()
  const matches = customers.filter(({ customer_id, orders_placed }) => (
    customer_id.includes(query) && customerOrderFilters[orderFilter](orders_placed)
  )).sort((a, b) => {
    const result = customerSorts[sort.column](a, b)
    return (sort.direction === 'ascending' ? result : -result) || customerSorts.id(a, b)
  })
  const firstMatch = page * customersPerPage
  const pageCount = Math.ceil(matches.length / customersPerPage)
  function sortCustomers(column, direction) {
    setSort((previous) => nextSort(previous, column, direction))
    setPage(0)
  }

  return (
    <>
      <h1>Customers</h1>
      <section aria-labelledby="search-heading">
        <h2 id="search-heading">Find a customer</h2>
        {error && (
          <div role="alert">
            <p>Couldn’t load the customer summary. Check that the API is running.</p>
            <button type="button" onClick={retry}>Try again</button>
          </div>
        )}
        {!error && rows === null && <p role="status">Loading customers…</p>}
        {rows?.length === 0 && <p>No customers found.</p>}
        {customers.length > 0 && (
          <>
            <div className="customer-filters">
              <label>
                Customer ID
                <input type="search" value={search} onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(0)
                }} />
              </label>
              <label>
                Paid orders
                <select value={orderFilter} onChange={(event) => {
                  setOrderFilter(event.target.value)
                  setPage(0)
                }}>
                  <option value="all">Any number</option>
                  <option value="none">No paid orders</option>
                  <option value="one">One paid order</option>
                  <option value="repeat">Two or more paid orders</option>
                </select>
              </label>
            </div>
            <p role="status">{matches.length
              ? `Showing ${units.format(firstMatch + 1)}–${units.format(Math.min(firstMatch + customersPerPage, matches.length))} of ${units.format(matches.length)} customers`
              : 'No customers match these filters.'}</p>
            {matches.length > 0 && (
              <CustomerTable customers={matches.slice(firstMatch, firstMatch + customersPerPage)}
                heading="search-heading" sort={sort} onSort={sortCustomers} />
            )}
            {pageCount > 1 && (
              <div className="pagination">
                <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
                <span>Page {page + 1} of {pageCount}</span>
                <button type="button" disabled={page === pageCount - 1} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            )}
          </>
        )}
      </section>
      {customers.length > 0 && <CustomerOrderChart customers={customers} />}
    </>
  )
}

function SalesPage() {
  const { rows, error, retry } = useApiRows('/api/sales/monthly')
  const [startMonth, setStartMonth] = useState('')
  const [endMonth, setEndMonth] = useState('')
  const monthlySales = rows?.map(({ month, net_sales_gbp }) => ({
    month,
    netSales: Number(net_sales_gbp),
  }))
  const visibleMonths = monthlySales?.filter(({ month }) =>
    (!startMonth || month >= startMonth) && (!endMonth || month <= endMonth)
  )

  return (
    <>
      <h1>Retail Sales Analytics</h1>
      <section aria-labelledby="sales-heading">
        <h2 id="sales-heading">Monthly net sales</h2>
        {error && (
          <div role="alert">
            <p>Couldn’t load monthly sales. Check that the API is running.</p>
            <button type="button" onClick={retry}>Try again</button>
          </div>
        )}
        {!error && rows === null && <p role="status">Loading monthly sales…</p>}
        {rows?.length === 0 && <p>No monthly sales data available.</p>}
        {monthlySales?.length > 0 && (
          <>
            <div className="month-filters">
              <label>
                Start month
                <select value={startMonth} onChange={(event) => setStartMonth(event.target.value)}>
                  <option value="">First available</option>
                  {monthlySales.map(({ month }) => (
                    <option key={month} value={month} disabled={Boolean(endMonth && month > endMonth)}>
                      {formatMonth(month)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                End month
                <select value={endMonth} onChange={(event) => setEndMonth(event.target.value)}>
                  <option value="">Last available</option>
                  {monthlySales.map(({ month }) => (
                    <option key={month} value={month} disabled={Boolean(startMonth && month < startMonth)}>
                      {formatMonth(month)}
                    </option>
                  ))}
                </select>
              </label>
              {(startMonth || endMonth) && (
                <button type="button" onClick={() => {
                  setStartMonth('')
                  setEndMonth('')
                }}>Reset dates</button>
              )}
              <span role="status">{visibleMonths.length} {visibleMonths.length === 1 ? 'month' : 'months'} shown</span>
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={visibleMonths} margin={{ top: 12, right: 24, bottom: 10, left: 4 }}>
                  <CartesianGrid vertical={false} stroke="#e0e7ed" />
                  <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={12} />
                  <YAxis tickFormatter={compactCurrency.format} width={65} />
                  <Tooltip labelFormatter={formatMonth} formatter={(value) => [currency.format(value), 'Net sales']} />
                  <Line dataKey="netSales" stroke="#18665e" strokeWidth={3} dot={{ r: 3 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {visibleMonths.some(({ month }) => month === partialMonth) && (
              <p className="note">* December 2011 is a partial month. The dataset ends on 9 December.</p>
            )}
          </>
        )}
      </section>
      <TopProducts />
    </>
  )
}

function App() {
  const path = window.location.pathname.replace(/\/$/, '')
  const purchasePath = path.match(/^\/customers\/([0-9]+)$/)
  const customersPage = path === '/customers' || Boolean(purchasePath)
  const customerId = purchasePath?.[1] ?? (
    path === '/customers' ? new URLSearchParams(window.location.search).get('customer') : null
  )
  let page = <SalesPage />
  if (customerId) page = <CustomerPurchases customerId={customerId} />
  else if (customersPage) page = <CustomersPage />
  return (
    <main>
      <nav aria-label="Dashboard">
        <a href="/" aria-current={customersPage ? undefined : 'page'}>Sales overview</a>
        <a href="/customers" aria-current={customersPage ? 'page' : undefined}>Customers</a>
      </nav>
      {page}
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
