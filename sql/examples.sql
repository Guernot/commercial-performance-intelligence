-- Execute on the generated commercial.sqlite database (SQLite).
-- Complete-portfolio scorecard at the November 2026 cut:
SELECT SUM(actual_minor)/100.0 AS bookings_eur,
       SUM(op_minor)/100.0 AS op_eur,
       SUM(py_minor)/100.0 AS comparable_py_eur,
       ROUND(100.0*SUM(actual_minor)/NULLIF(SUM(op_minor),0),2) AS attainment_pct,
       ROUND(100.0*SUM(contribution_minor)/NULLIF(SUM(actual_minor),0),2) AS contribution_pct
FROM v_commercial_month WHERE month<='2026-11';

-- Geographic performance and comparable YTD variance. Ratio of sums, not average seller attainment.
SELECT r.region,r.country, SUM(v.actual_minor)/100.0 AS bookings_eur,
       SUM(v.op_minor)/100.0 AS op_eur, SUM(v.actual_minor-v.op_minor)/100.0 AS variance_eur,
       ROUND(100.0*SUM(v.actual_minor)/NULLIF(SUM(v.op_minor),0),2) AS attainment_pct
FROM v_commercial_month v JOIN dim_rep r USING(rep_id)
WHERE v.month<='2026-11'
GROUP BY r.region,r.country ORDER BY bookings_eur DESC;

-- Account concentration across 2026 closed months.
WITH accounts AS (
 SELECT account_id,SUM(net_minor) AS booked_minor
 FROM fact_booking WHERE month BETWEEN '2026-01' AND '2026-11' GROUP BY account_id
), ranked AS (
 SELECT *,ROW_NUMBER() OVER (ORDER BY booked_minor DESC,account_id) AS rank
 FROM accounts
)
SELECT SUM(CASE WHEN rank<=5 THEN booked_minor ELSE 0 END)/100.0 AS top5_eur,
       100.0*SUM(CASE WHEN rank<=5 THEN booked_minor ELSE 0 END)/NULLIF(SUM(booked_minor),0) AS top5_share_pct
FROM ranked;

-- Forecast version movement: actual and forecast remaining-month components.
SELECT version,SUM(closed_minor)/100.0 AS known_bookings_eur,
       SUM(forecast_minor)/100.0 AS remaining_forecast_eur,
       SUM(outlook_minor)/100.0 AS full_year_outlook_eur
FROM v_forecast_version GROUP BY version ORDER BY version;

-- Per-quarter payout reconciliation, summing per-seller payouts (not payout on aggregate attainment).
SELECT quarter, COUNT(*) AS rep_quarters,
       SUM(earned_minor)/100.0 AS closed_quarter_earned_eur,
       SUM(projected_payout_minor)/100.0 AS latest_estimate_eur
FROM v_sip GROUP BY quarter ORDER BY quarter;

-- Product whitespace candidates without inferred propensity.
SELECT p.product_name,COUNT(*) AS observed_gap_count
FROM v_whitespace w JOIN dim_product p USING(product_id)
GROUP BY p.product_name ORDER BY observed_gap_count DESC;
