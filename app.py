from flask import Flask, render_template, request, jsonify
import pandas as pd
import random
import os

app = Flask(__name__)
UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
BUILTIN_CSV = "sample_sales.csv"

def load_df(filepath):
    df = pd.read_csv(filepath)
    df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]
    if "date" in df.columns:
        df["date"]      = pd.to_datetime(df["date"], errors="coerce")
        df["month"]     = df["date"].dt.strftime("%b")
        df["month_num"] = df["date"].dt.month
        df["quarter"]   = df["date"].dt.quarter
        df["year"]      = df["date"].dt.year.astype(str)
    for col in ["revenue", "orders", "aov"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
    return df

def build_payload(df):
    total_rev = int(df["revenue"].sum())
    total_ord = int(df["orders"].sum())
    total_aov = round(total_rev / total_ord, 2) if total_ord else 0
    monthly = (
        df.groupby(["month_num", "month"], as_index=False)
        .agg(revenue=("revenue","sum"), orders=("orders","sum"))
        .sort_values("month_num")
    )
    monthly_rev = [int(v) for v in monthly["revenue"]]
    monthly_ord = [int(v) for v in monthly["orders"]]
    monthly_aov = [round(r/o,2) if o else 0 for r,o in zip(monthly_rev, monthly_ord)]
    cat_rev = df.groupby("category", as_index=False)["revenue"].sum().sort_values("revenue", ascending=False)
    reg_rev = df.groupby("region",   as_index=False)["revenue"].sum().sort_values("revenue", ascending=False)
    top_products = (
        df.groupby("product", as_index=False)
        .agg(revenue=("revenue","sum"), orders=("orders","sum"))
        .assign(aov=lambda x: (x["revenue"]/x["orders"]).round(2))
        .sort_values("revenue", ascending=False).head(8)
    )
    regions    = sorted(df["region"].dropna().unique().tolist())
    categories = sorted(df["category"].dropna().unique().tolist())
    years      = sorted(df["year"].dropna().unique().tolist()) if "year" in df.columns else []
    return {
        "kpis":     {"revenue": total_rev, "orders": total_ord, "aov": total_aov},
        "monthly":  {"labels": monthly["month"].tolist(), "revenue": monthly_rev, "orders": monthly_ord, "aov": monthly_aov},
        "category": {"labels": cat_rev["category"].tolist(), "values": [int(v) for v in cat_rev["revenue"]]},
        "region":   {"labels": reg_rev["region"].tolist(),   "values": [int(v) for v in reg_rev["revenue"]]},
        "products": top_products.to_dict(orient="records"),
        "filters":  {"regions": regions, "categories": categories, "years": years},
    }

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/products")
def products():
    return render_template("products.html")

@app.route("/customers")
def customers():
    return render_template("customers.html")

@app.route("/reports")
def reports():
    return render_template("reports.html")

@app.route("/api/builtin")
def api_builtin():
    region   = request.args.get("region", "all")
    category = request.args.get("category", "all")
    year     = request.args.get("year", "all")
    df = load_df(BUILTIN_CSV)
    if region   != "all": df = df[df["region"]   == region]
    if category != "all": df = df[df["category"] == category]
    if year     != "all" and "year" in df.columns: df = df[df["year"] == year]
    return jsonify(build_payload(df))

@app.route("/api/upload", methods=["POST"])
def api_upload():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
    f = request.files["file"]
    if not f.filename.endswith(".csv"):
        return jsonify({"error": "Only CSV files are supported"}), 400
    path = os.path.join(UPLOAD_FOLDER, "uploaded.csv")
    f.save(path)
    try:
        df = load_df(path)
        return jsonify(build_payload(df))
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/filter", methods=["POST"])
def api_filter():
    body     = request.get_json()
    region   = body.get("region", "all")
    category = body.get("category", "all")
    year     = body.get("year", "all")
    source   = body.get("source", "builtin")
    path     = os.path.join(UPLOAD_FOLDER, "uploaded.csv") if source == "upload" else BUILTIN_CSV
    df = load_df(path)
    if region   != "all": df = df[df["region"]   == region]
    if category != "all": df = df[df["category"] == category]
    if year     != "all" and "year" in df.columns: df = df[df["year"] == year]
    return jsonify(build_payload(df))

@app.route("/api/products")
def api_products():
    df = load_df(BUILTIN_CSV)
    prod_detail = (
        df.groupby(["product","category","region"], as_index=False)
        .agg(revenue=("revenue","sum"), orders=("orders","sum"))
        .assign(aov=lambda x: (x["revenue"]/x["orders"]).round(2))
        .sort_values("revenue", ascending=False)
    )
    best_region = prod_detail.sort_values("revenue", ascending=False).groupby("product", as_index=False).first()
    cat_summary = (
        df.groupby("category", as_index=False)["revenue"].sum()
        .sort_values("revenue", ascending=False)
    )
    return jsonify({"products": best_region.to_dict(orient="records"), "cat_summary": cat_summary.to_dict(orient="records")})

FIRST_NAMES = ["Aarav","Priya","Rohan","Divya","Kiran","Sneha","Arjun","Ananya","Vikram","Pooja",
               "Raj","Meera","Aditya","Kavya","Siddharth","Deepa","Rahul","Nisha","Suresh","Lakshmi",
               "James","Sarah","Michael","Emma","David","Olivia","Chris","Sophia","Daniel","Ava"]
LAST_NAMES  = ["Sharma","Patel","Kumar","Singh","Reddy","Nair","Iyer","Gupta","Shah","Mehta",
               "Smith","Johnson","Williams","Brown","Jones","Garcia","Miller","Davis","Wilson","Moore"]

def assign_segment(spend, orders):
    if spend > 15000 and orders > 400: return "Champions"
    if spend > 8000  or  orders > 250: return "Loyal"
    if spend < 3000  and orders < 100: return "New"
    return "At Risk"

@app.route("/api/customers")
def api_customers():
    df = load_df(BUILTIN_CSV)
    regions    = sorted(df["region"].dropna().unique().tolist())
    categories = sorted(df["category"].dropna().unique().tolist())
    random.seed(42)
    customers = []
    for i, region in enumerate(regions):
        rdf = df[df["region"] == region]
        total_rev = rdf["revenue"].sum()
        total_ord = rdf["orders"].sum()
        n = max(8, min(15, int(total_rev // 4000)))
        for j in range(n):
            random.seed(i*100+j)
            share  = random.uniform(0.04, 0.18)
            spend  = round(total_rev*share/n*(0.8+random.random()*0.4), 2)
            orders = max(30, int(total_ord*share/n*(0.7+random.random()*0.5)))
            customers.append({
                "name":         f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}",
                "region":       region,
                "total_spend":  round(spend, 2),
                "order_count":  orders,
                "avg_order":    round(spend/orders, 2) if orders else 0,
                "fav_category": random.choice(categories),
                "segment":      assign_segment(spend, orders),
            })
    customers.sort(key=lambda x: x["total_spend"], reverse=True)
    random.seed(7)
    monthly_new = [random.randint(18,55) for _ in range(12)]
    return jsonify({"customers": customers, "monthly_labels": ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], "monthly_new": monthly_new})

@app.route("/api/reports")
def api_reports():
    df = load_df(BUILTIN_CSV)
    month_map = {1:"Jan",2:"Feb",3:"Mar",4:"Apr",5:"May",6:"Jun",7:"Jul",8:"Aug",9:"Sep",10:"Oct",11:"Nov",12:"Dec"}
    monthly_g = df.groupby("month_num", as_index=False).agg(revenue=("revenue","sum"), orders=("orders","sum")).sort_values("month_num")
    monthly = []
    for _, row in monthly_g.iterrows():
        rev=int(row["revenue"]); ord_=int(row["orders"])
        monthly.append({"label": month_map[int(row["month_num"])], "revenue": rev, "orders": ord_, "aov": round(rev/ord_,2) if ord_ else 0})
    quarterly_g = df.groupby("quarter", as_index=False).agg(revenue=("revenue","sum"), orders=("orders","sum")).sort_values("quarter")
    quarterly = []
    for _, row in quarterly_g.iterrows():
        rev=int(row["revenue"]); ord_=int(row["orders"])
        quarterly.append({"label": f"Q{int(row['quarter'])}", "revenue": rev, "orders": ord_, "aov": round(rev/ord_,2) if ord_ else 0})
    cat_by_period = {}
    for cat in df["category"].dropna().unique():
        cdf = df[df["category"]==cat].groupby("month_num", as_index=False)["revenue"].sum()
        cat_by_period[cat] = {month_map[int(r["month_num"])]: int(r["revenue"]) for _, r in cdf.iterrows()}
    return jsonify({"monthly": monthly, "quarterly": quarterly, "cat_by_period": cat_by_period})

if __name__ == "__main__":
    app.run(debug=True)
