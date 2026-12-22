-- Aggregate each fact independently before joining at a shared grain.
-- This prevents multiplying targets by transaction-line cardinality.
CREATE VIEW v_commercial_month AS
WITH a AS (
  SELECT month,rep_id,product_id, SUM(net_minor) AS actual_minor,
         SUM(net_minor-direct_cost_minor) AS contribution_minor,
         SUM(gross_minor) AS gross_minor,SUM(discount_minor) AS discount_minor,
         COUNT(*) AS booking_lines
  FROM fact_booking WHERE month BETWEEN '2026-01' AND '2026-11'
  GROUP BY month,rep_id,product_id
), py AS (
  SELECT replace(month,'2025-','2026-') AS month,rep_id,product_id,
         SUM(net_minor) AS py_minor
  FROM fact_booking WHERE substr(month,1,4)='2025'
  GROUP BY month,rep_id,product_id
)
SELECT p.month,p.rep_id,p.product_id,
       p.target_minor AS op_minor, COALESCE(py.py_minor,0) AS py_minor,
       CASE WHEN p.month<='2026-11' THEN COALESCE(a.actual_minor,0) END AS actual_minor,
       CASE WHEN p.month<='2026-11' THEN COALESCE(a.contribution_minor,0) END AS contribution_minor,
       CASE WHEN p.month<='2026-11' THEN COALESCE(a.gross_minor,0) END AS gross_minor,
       CASE WHEN p.month<='2026-11' THEN COALESCE(a.discount_minor,0) END AS discount_minor,
       CASE WHEN p.month<='2026-11' THEN COALESCE(a.booking_lines,0) END AS booking_lines,
       CASE WHEN p.month<='2026-11' THEN COALESCE(a.actual_minor,0)
            ELSE f.forecast_minor END AS latest_estimate_minor
FROM fact_plan p
LEFT JOIN a USING(month,rep_id,product_id)
LEFT JOIN py USING(month,rep_id,product_id)
LEFT JOIN fact_forecast f ON f.version='2026-11' AND f.month=p.month AND f.rep_id=p.rep_id AND f.product_id=p.product_id;

-- Latest estimate: actuals through that version's closed month, its remaining forecast.
CREATE VIEW v_forecast_version AS
WITH versions(version) AS (VALUES('2026-09'),('2026-11')),
a AS (
 SELECT month,rep_id,product_id,SUM(net_minor) AS actual_minor
 FROM fact_booking WHERE substr(month,1,4)='2026' GROUP BY month,rep_id,product_id
)
SELECT v.version,p.month,p.rep_id,p.product_id,p.target_minor,
       CASE WHEN p.month<=v.version THEN COALESCE(a.actual_minor,0) ELSE 0 END AS closed_minor,
       CASE WHEN p.month>v.version THEN f.forecast_minor ELSE 0 END AS forecast_minor,
       CASE WHEN p.month<=v.version THEN COALESCE(a.actual_minor,0) ELSE f.forecast_minor END AS outlook_minor
FROM versions v CROSS JOIN fact_plan p
LEFT JOIN a ON a.month=p.month AND a.rep_id=p.rep_id AND a.product_id=p.product_id
LEFT JOIN fact_forecast f ON f.version=v.version AND f.month=p.month AND f.rep_id=p.rep_id AND f.product_id=p.product_id;

CREATE VIEW v_open_pipeline AS
SELECT *,CASE WHEN category='Omitted' THEN 0 ELSE amount_minor END AS eligible_minor,
       CASE WHEN category='Omitted' THEN 0 ELSE (amount_minor*probability_pct+50)/100 END AS weighted_minor
FROM fact_pipeline;

-- Quarterly incentives rely on all products for the seller and full-quarter quota.
-- Attainment rounded to basis points, then piecewise payout factor, capped at 150%.
CREATE VIEW v_sip AS
WITH q AS (
 SELECT c.rep_id,m.year,m.quarter,SUM(c.op_minor) AS quota_minor,
        SUM(COALESCE(c.actual_minor,0)) AS actual_minor,
        SUM(c.latest_estimate_minor) AS projected_minor
 FROM v_commercial_month c JOIN dim_month m USING(month)
 GROUP BY c.rep_id,m.year,m.quarter
), bps AS (
 SELECT q.*,i.target_bonus_minor,
   (actual_minor*10000+quota_minor/2)/quota_minor AS actual_bps,
   (projected_minor*10000+quota_minor/2)/quota_minor AS projected_bps
 FROM q JOIN fact_incentive i USING(rep_id,year,quarter)
), factors AS (
 SELECT *,
  CASE WHEN actual_bps<8000 THEN 0 WHEN actual_bps<10000 THEN (actual_bps-8000)*5 ELSE min(15000,10000+(actual_bps-10000)*2) END AS actual_factor_bps,
  CASE WHEN projected_bps<8000 THEN 0 WHEN projected_bps<10000 THEN (projected_bps-8000)*5 ELSE min(15000,10000+(projected_bps-10000)*2) END AS projected_factor_bps
 FROM bps
)
SELECT *,CASE WHEN quarter<4 THEN (target_bonus_minor*actual_factor_bps+5000)/10000 END AS earned_minor,
       (target_bonus_minor*projected_factor_bps+5000)/10000 AS projected_payout_minor,
       CASE WHEN quarter<4 THEN 'Closed quarter' ELSE 'Open quarter — estimate only' END AS status
FROM factors;

-- Example of an account/product whitespace candidate. No booking observed in 2026 YTD.
-- Absence of bookings is not evidence of product fit or unused market potential.
CREATE VIEW v_whitespace AS
WITH active AS (
 SELECT DISTINCT rep_id,account_id FROM fact_booking WHERE month BETWEEN '2025-01' AND '2026-11'
), purchased AS (
 SELECT DISTINCT rep_id,account_id,product_id FROM fact_booking WHERE month BETWEEN '2026-01' AND '2026-11'
)
SELECT a.rep_id,a.account_id,p.product_id FROM active a CROSS JOIN dim_product p
LEFT JOIN purchased b ON b.rep_id=a.rep_id AND b.account_id=a.account_id AND b.product_id=p.product_id
WHERE b.product_id IS NULL;
