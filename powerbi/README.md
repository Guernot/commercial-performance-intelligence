# Rebuild the commercial model in Power BI Desktop

This is a **Power BI-ready implementation guide and DAX reference**, not a pre-built PBIX, published Power BI workspace, or Power BI certification. The SQL and browser engines are verified by automated tests; the DAX definitions need to be created and verified in Power BI Desktop.

## 1. Generate source extracts

From the project root:

```sh
python tools/build.py --output out
```

This creates a SQLite database, nine source CSVs, five curated reporting CSVs and a hash/row-count manifest. For browser-only use, Data & Power BI also offers the nine source tables as CSV. To use all curated measures, generate the full local extract. All data is fictional and denominated in EUR integer cents. In Power Query, keep IDs, version, month, category and labels as **Text**, year/month_no/quarter/count and amounts as **Whole Number**. For nullable amounts in reporting views leave empty fields as null, not zero. For the period key, preserve YYYY-MM text (sort by this key). Do not auto-detect relationships or import both row-level and aggregate tables into a circular network.

## 2. Star schema and relationships

Import the tables under their exact filename (without extension). Set manual one-to-many, single-direction relationships from dimensions to each listed fact. Use the key on the left to the matching key on the right.

| Dimension | Related facts or curated views |
|---|---|
| dim_month[month] | fact_booking[month], fact_plan[month], fact_forecast[month], v_commercial_month[month], v_forecast_version[month], fact_pipeline[close_month], v_open_pipeline[close_month] |
| dim_rep[rep_id] | fact_booking, fact_plan, fact_forecast, fact_pipeline, fact_incentive, v_commercial_month, v_forecast_version, v_open_pipeline, v_sip, v_whitespace [rep_id] |
| dim_product[product_id] | fact_booking, fact_plan, fact_forecast, fact_pipeline, v_commercial_month, v_forecast_version, v_open_pipeline, v_whitespace [product_id] |
| dim_account[account_id] | fact_booking, fact_pipeline, v_open_pipeline, v_whitespace [account_id] |

Never relate fact tables directly. fact_incentive and v_sip have quarterly grain and no month or product/account relationship. v_forecast_version contains overlapping dated scenarios, so always filter exactly one version before summing outlook. Inactive relationship or period slicing for forecast-version date can be added independently, but is not necessary for this project.

## 3. Create the report pages

Use [measures.dax](measures.dax): create each named measure separately.

- **Commercial scorecard:** v_commercial_month with region/country/rep/product slicers and month on columns/axis. Filter months through 2026-11 for closed-period visualisations. Show bookings, OP attainment, comparable PY, margin proxy and discount.
- **FY plan:** full-year OP and LE measures remove month filtering. Add a separate comparison of v_forecast_version filtered to 2026-09 and 2026-11; compare their total outlook by version. The two are alternatives, never additive. Coverage compares December eligible open pipeline with remaining annual OP; omit account filters on this page because the denominator has no account grain.
- **Customer analytics:** fact_booking, account segment and industry, product, month (2026-01 through 2026-11). Use Account Bookings EUR, Account Contribution EUR and Active Accounts. Never attach account-grain filters to OP measures, because no account targets exist. v_whitespace is a separate observed non-purchase candidate list, not propensity or market size.
- **SIP:** v_sip, dim_rep region/country, v_sip quarter. Don't apply date/product/account filters. Closed earned and Q4 forecast payouts are distinct. Use closed-quarter and estimated metrics separately; compare the exact SQL result to Recomputed SIP Latest Estimate EUR.

## Verification anchors (complete portfolio)

For the November 2026 cut, the deterministic SQL extract yields the values shown in the repository README. For Power BI validation, use no seller, geography, product or account filters, selected Jan–Nov 2026 for closed-period KPIs, and all 2026 quarters for SIP. Confirm each measure against v_commercial_month and v_sip, including null future actuals, full-year forecast, and per-rep payout rounding. Differences must be investigated before use.

## Model limitations

Bookings are closed-won commercial amounts, not IFRS 15/GAAP recognised revenue or cash receipts. Direct contribution is an illustrative bookings less direct-cost proxy, not audited gross profit. The fictitious SIP rules are a demonstration only, not employment terms, payroll, or employer rules. No real CRM connection, Power BI Service tenant, or actual employer data is used.
