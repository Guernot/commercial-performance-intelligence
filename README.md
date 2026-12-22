# Commercial Performance Intelligence

> **Portfolio case study** · [View the full portfolio](https://guernot.github.io/#case-commercial) · [Commercial dashboard](https://guernot.github.io/commercial-performance-intelligence/)
>
> **Business challenge:** Commercial performance and sales incentive controls  
> **Demonstration:** SQL star schema, forecast coverage, whitespace and illustrative incentive analysis.  
> **Synthetic reference:** 2,047 synthetic booking lines · 312 open opportunities · 96 fictional accounts

**Revenue Operations · Commercial Excellence · SQL · Power BI / DAX · Sales Incentives**

A portfolio project by [Guernot Exantus](https://github.com/Guernot), demonstrating how a commercial team can turn a relational sales dataset into a reconciled management scorecard, account portfolio analysis and transparent quarterly incentive calculation.

[**Open the interactive dashboard**](https://guernot.github.io/commercial-performance-intelligence/) · [SQL schema](sql/schema.sql) · [Power BI model guide](powerbi/README.md) · [DAX measure reference](powerbi/measures.dax)

> **Independent synthetic demonstration.** All sellers, customers, territories, deals, compensation targets and performance figures are generated from a fixed pseudorandom seed. No employer, customer, payroll, real CRM data or credentials are included. Bookings are simulated commercial contract amounts, not recognised revenue; incentives are illustrative calculations, not employment terms or payroll.

## Business questions answered

- How are closed-won bookings performing against the fixed operating plan and comparable prior year?
- Which territories, sellers, products and deal types explain the observed booking mix?
- How did the September forecast change after October–November actuals and a December forecast revision?
- How much eligible December pipeline covers the remaining annual OP gap? Gross and probability-weighted coverage are separate indicators from the forecast.
- Where is customer concentration high, and which previously active seller-account pairs have no booking for a product in the current YTD window?
- What quarterly incentive payouts are calculated under a documented hypothetical plan? Closed-quarter amounts are separated from open-quarter estimates.

## Dataset and architecture

```mermaid
flowchart LR
    G[Deterministic Python demo generator] --> DB[(SQLite star schema)]
    DB --> V[Validated SQL reporting views]
    DB --> JS[Generated fictional fact & dimension modules]
    V --> CSV[CSV extracts + hash manifest]
    CSV --> BI[Power BI Desktop model guide and DAX]
    JS --> WEB[Offline browser engine]
    T[Independent SQL / JS parity tests] --> V
    T --> WEB
```

| Table | Grain | Rows |
| --- | --- | ---: |
| dim_month | Month | 27 |
| dim_rep | Seller, region and country | 12 |
| dim_account | Fictional customer, segment and industry | 96 |
| dim_product | Product | 5 |
| fact_booking | Closed-won booking line | 2,047 |
| fact_plan | 2026 month × seller × product | 720 |
| fact_forecast | Version × future month × seller × product | 240 |
| fact_pipeline | Open opportunity at 30 Nov 2026 | 312 |
| fact_incentive | 2026 seller × quarter | 48 |

Foreign keys, primary keys, exact arithmetic and independent aggregation before joins protect the model from grain multiplication. The SQLite generator uses Python's standard library only. The public dashboard performs independent client-side calculations on compact exported facts; no SQL server, APIs, external CDN or authentication required.

## Example output — November 2026 cut

All values are synthetic. Closed-period comparison is January–November for both years; full-year plan includes December and the latest estimate uses known bookings plus a December-only forecast.

| Metric | Value |
| --- | ---: |
| YTD bookings | €14,819,701.00 |
| YTD operating plan | €17,629,900.00 |
| YTD OP attainment | 84.06% |
| Comparable 2025 bookings | €12,615,513.00 |
| YoY growth | +17.47% |
| FY operating plan | €19,764,000.00 |
| November version latest estimate | €16,741,413.00 |
| Remaining FY OP gap after closed bookings | €4,944,299.00 |
| December eligible pipeline, gross | €6,261,000.00 |
| December probability-weighted pipeline | €3,094,300.00 |
| Gross / weighted gap coverage | 1.27× / 0.63× |
| Closed-quarter calculated incentive | €70,562.29 |
| Q4 projected incentive (not earned) | €24,695.69 |
| Observed whitespace review candidates | 55 |

## Business rules and interpretation

- **Operating plan:** frozen 2026 monthly quotas at seller/product grain; actuals through 30 Nov. December actuals are null in the SQL view. YTD PY follows the same closed months. Zero observed bookings in a closed month differ from missing future actuals.
- **Booking value:** gross minus discount. Direct contribution = net booking amount minus illustrative direct cost; it is not audited margin.
- **Forecast:** FC9+3 (30 September) and FC11+1 (30 November) each combine actuals through their version month with that version's remaining monthly forecast. The movement bridge replaces October–November's prior forecast with actuals and isolates the December revision. Forecast versions are alternative scenarios, not additive. The generator uses hypothetical forecasts and does not claim predictive model accuracy.
- **Coverage:** eligible December open opportunity values, excluding Omitted, divided by max(annual OP − closed bookings, 0). Weighted values round individually using stated CRM probability. Coverage is undefined when the gap is zero. Open pipeline is not added to the latest estimate.
- **Whitespace:** unique seller-account pairs observed between Jan 2025 and Nov 2026 without a booking for a product in Jan–Nov 2026; a review list, not validated customer propensity, cross-sell value or untapped market size.
- **SIP:** individual full-quarter seller quota summed across all products. Attainment rounded half-up to basis points; 0 payout below 80%, linear ramp from 0 to 100% factor at 100% attainment, 2× marginal accelerator above quota, capped at 150% factor at/above 125% attainment. Payout rounded to euro cents per seller-quarter then summed. Actuals from Q1–Q3 use closed quarters, Q4 payout uses closed October/November plus December forecast; Q4 earned is deliberately null. Product and reporting-period filters do not alter SIP; its quarter control and seller/geography filters do. Actual compensation may depend on other conditions not modelled.

## Reproduce and verify

```sh
python tools/build.py --output out --web web/demo-data.js
python -m unittest discover -s tests -p 'test_*.py' -v
node --test tests/*.test.mjs
python -m http.server 8000 --directory web
```

Then open `http://localhost:8000`. The generator refuses to overwrite an existing database; use a new output folder. `out/` contains the generated database, nine source tables, five curated views and SHA-256 manifest. The browser's separate aggregation engine is checked against every SQLite cube row, seller-quarter result, whitespace candidate and forecast total. CI also checks fixed seed reproducibility and invalid-data rejection.

## Power BI

See [rebuild instructions](powerbi/README.md) for explicit relationships, typing, page-specific scope and [individual DAX measures](powerbi/measures.dax). CSV extracts and DAX reference are provided; **a native PBIX file or Power BI Service report is not included**. DAX definitions have not been executed in Power BI Desktop here. SQL/JavaScript results are independently reconciled and serve as verification anchors for the BI rebuild.

## Related work

- [AI Financial Reporting](https://github.com/Guernot/ai-financial-reporting): FP&A reporting, CRM scenarios, revenue planning and temporal forecast risk copilot.
- [Oblidia technical showcase](https://github.com/Guernot/oblidia-showcase): independent technical privacy auditing showcase.

Author: [Guernot Exantus](https://github.com/Guernot) — Revenue Operations, Business Intelligence & AI Automation.
