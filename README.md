# Sales-Analytics
An end-to-end retail analytics platform for analysing sales performance, product trends and customer behaviour using Python, PostgreSQL, FastAPI and React

## Run the API locally

Set up and load the PostgreSQL database using [DATASET.md](DATASET.md). From the repository root, use Python 3.10 or newer:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m uvicorn backend.main:app
```

Open [API docs](http://127.0.0.1:8000/docs) or request [monthly sales](http://127.0.0.1:8000/sales/monthly). The API defaults to the local `sales_analytics` database. Set `DATABASE_URL` to use a different connection.

Each monthly row has a date, a net sales amount in GBP as a decimal string, and an integer order count.

## Run the dashboard locally

Keep the API running on port 8000. In a second terminal, run:

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. The dashboard fetches monthly sales through the Vite development proxy. Run `npm run build` to check the production bundle.
