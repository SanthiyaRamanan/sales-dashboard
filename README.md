# Sales Dashboard

A full-stack sales analytics dashboard built with Flask + Chart.js.

## Features
- KPI cards: Revenue, Orders, AOV, Top Category
- Charts: Monthly revenue, Category donut, Orders & AOV trend, Region comparison
- Top products table with revenue share bars
- Filters: Region, Category, Year (all dynamic)
- Upload your own CSV file
- Export top products to CSV
- Built-in sample data (120 rows, 10 products, 4 regions, 5 categories)

## Setup

### 1. Install dependencies
```bash
pip install -r requirements.txt
```

### 2. Run the app
```bash
python app.py
```

### 3. Open in browser
```
http://localhost:5000
```

## CSV Format for Upload

Your CSV must have these columns (case-insensitive):

| Column   | Type   | Example              |
|----------|--------|----------------------|
| date     | date   | 2024-03-15           |
| product  | text   | ProBook Laptop 15"   |
| category | text   | Electronics          |
| region   | text   | North                |
| orders   | number | 12                   |
| revenue  | number | 17988                |
| aov      | number | 1499                 |

A sample file `sample_sales.csv` is included.

## Project Structure

```
sales_dashboard/
├── app.py               # Flask backend + API routes
├── sample_sales.csv     # Built-in demo data (120 rows)
├── requirements.txt
├── templates/
│   └── index.html       # Dashboard UI
├── static/
│   ├── css/style.css    # All styles
│   └── js/dashboard.js  # Chart.js logic + API calls
└── uploads/             # Auto-created for uploaded CSVs
```

## API Endpoints

| Route           | Method | Description                        |
|-----------------|--------|------------------------------------|
| `/`             | GET    | Dashboard UI                       |
| `/api/builtin`  | GET    | Load built-in data with filters    |
| `/api/upload`   | POST   | Upload CSV + get dashboard data    |
| `/api/filter`   | POST   | Apply filters to current dataset   |
