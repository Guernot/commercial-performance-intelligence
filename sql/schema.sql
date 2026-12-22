PRAGMA foreign_keys = ON;

CREATE TABLE dim_month (
  month TEXT PRIMARY KEY CHECK(length(month)=7),
  year INTEGER NOT NULL, month_no INTEGER NOT NULL CHECK(month_no BETWEEN 1 AND 12),
  quarter INTEGER NOT NULL CHECK(quarter BETWEEN 1 AND 4),
  CHECK(month=printf('%04d-%02d',year,month_no)),
  CHECK(quarter=(month_no-1)/3+1)
) WITHOUT ROWID;
CREATE TABLE dim_rep (
  rep_id TEXT PRIMARY KEY, rep_name TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL, country TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE dim_account (
  account_id TEXT PRIMARY KEY, account_name TEXT NOT NULL UNIQUE,
  segment TEXT NOT NULL, industry TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE dim_product (
  product_id TEXT PRIMARY KEY, product_name TEXT NOT NULL UNIQUE,
  family TEXT NOT NULL
) WITHOUT ROWID;
-- Closed-won booking lines. No recognised-revenue or cash claims.
CREATE TABLE fact_booking (
  booking_id TEXT PRIMARY KEY,
  month TEXT NOT NULL REFERENCES dim_month,
  rep_id TEXT NOT NULL REFERENCES dim_rep,
  account_id TEXT NOT NULL REFERENCES dim_account,
  product_id TEXT NOT NULL REFERENCES dim_product,
  deal_type TEXT NOT NULL CHECK(deal_type IN ('New business','Renewal','Expansion')),
  gross_minor INTEGER NOT NULL CHECK(gross_minor>0),
  discount_minor INTEGER NOT NULL CHECK(discount_minor>=0 AND discount_minor<gross_minor),
  net_minor INTEGER NOT NULL CHECK(net_minor=gross_minor-discount_minor),
  direct_cost_minor INTEGER NOT NULL CHECK(direct_cost_minor>=0 AND direct_cost_minor<=net_minor)
) WITHOUT ROWID;
-- Fixed 2026 operating plan, at month x seller x product grain.
CREATE TABLE fact_plan (
  month TEXT NOT NULL REFERENCES dim_month CHECK(substr(month,1,4)='2026'),
  rep_id TEXT NOT NULL REFERENCES dim_rep,
  product_id TEXT NOT NULL REFERENCES dim_product,
  target_minor INTEGER NOT NULL CHECK(target_minor>0),
  PRIMARY KEY(month,rep_id,product_id)
) WITHOUT ROWID;
-- Frozen forecast for future months; replaces, never adds to, actuals.
CREATE TABLE fact_forecast (
  version TEXT NOT NULL CHECK(version IN ('2026-09','2026-11')),
  month TEXT NOT NULL REFERENCES dim_month CHECK(substr(month,1,4)='2026' AND month>version),
  rep_id TEXT NOT NULL REFERENCES dim_rep,
  product_id TEXT NOT NULL REFERENCES dim_product,
  forecast_minor INTEGER NOT NULL CHECK(forecast_minor>=0),
  PRIMARY KEY(version,month,rep_id,product_id)
) WITHOUT ROWID;
-- Opening CRM pipeline, captured 30 Nov 2026. Closed records belong in booking facts.
CREATE TABLE fact_pipeline (
  opportunity_id TEXT PRIMARY KEY,
  snapshot_date TEXT NOT NULL CHECK(snapshot_date='2026-11-30'),
  close_month TEXT NOT NULL REFERENCES dim_month CHECK(close_month>='2026-12'),
  rep_id TEXT NOT NULL REFERENCES dim_rep,
  account_id TEXT NOT NULL REFERENCES dim_account,
  product_id TEXT NOT NULL REFERENCES dim_product,
  deal_type TEXT NOT NULL CHECK(deal_type IN ('New business','Renewal','Expansion')),
  stage TEXT NOT NULL CHECK(stage IN ('Discovery','Qualification','Proposal','Negotiation')),
  category TEXT NOT NULL CHECK(category IN ('Pipeline','Upside','Commit','Omitted')),
  probability_pct INTEGER NOT NULL CHECK(probability_pct BETWEEN 0 AND 100),
  amount_minor INTEGER NOT NULL CHECK(amount_minor>0)
) WITHOUT ROWID;
-- Fictitious quarterly bonus targets; no actual payroll or employer SIP rules.
CREATE TABLE fact_incentive (
  year INTEGER NOT NULL CHECK(year=2026),
  quarter INTEGER NOT NULL CHECK(quarter BETWEEN 1 AND 4),
  rep_id TEXT NOT NULL REFERENCES dim_rep,
  target_bonus_minor INTEGER NOT NULL CHECK(target_bonus_minor>0),
  PRIMARY KEY(year,quarter,rep_id)
) WITHOUT ROWID;
CREATE INDEX ix_booking_month_rep_product ON fact_booking(month,rep_id,product_id);
CREATE INDEX ix_booking_account ON fact_booking(account_id,product_id);
CREATE INDEX ix_pipeline_month_rep_product ON fact_pipeline(close_month,rep_id,product_id);
