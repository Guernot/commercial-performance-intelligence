import hashlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from tools.build import connect, create_demo, dataset, export, validate, ROOT

class WarehouseTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.db=connect();create_demo(cls.db);validate(cls.db)
 @classmethod
 def tearDownClass(cls): cls.db.close()
 def scalar(self,q):return self.db.execute(q).fetchone()[0]
 def test_relations_and_grain(self):
  self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM dim_rep"),12)
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM dim_account"),96)
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM fact_plan"),720)
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM v_commercial_month"),720)
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM v_forecast_version"),1440)
  with self.assertRaises(sqlite3.IntegrityError):
   self.db.execute("INSERT INTO fact_plan VALUES('2026-01','UNKNOWN','P01',100)")
  with self.assertRaises(sqlite3.IntegrityError):
   self.db.execute("INSERT INTO fact_plan SELECT * FROM fact_plan LIMIT 1")
 def test_matches_booking_totals_and_prior_year(self):
  self.assertEqual(self.scalar("SELECT SUM(actual_minor) FROM v_commercial_month"),self.scalar("SELECT SUM(net_minor) FROM fact_booking WHERE substr(month,1,4)='2026'"))
  self.assertEqual(self.scalar("SELECT SUM(py_minor) FROM v_commercial_month WHERE month<='2026-11'"),self.scalar("SELECT SUM(net_minor) FROM fact_booking WHERE month BETWEEN '2025-01' AND '2025-11'"))
  self.assertEqual(self.scalar("SELECT SUM(op_minor) FROM v_commercial_month"),self.scalar("SELECT SUM(target_minor) FROM fact_plan"))
  self.assertEqual(self.scalar("SELECT SUM(contribution_minor) FROM v_commercial_month"),self.scalar("SELECT SUM(net_minor-direct_cost_minor) FROM fact_booking WHERE substr(month,1,4)='2026'"))
 def test_future_actuals_null(self):
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM v_commercial_month WHERE month='2026-12' AND actual_minor IS NOT NULL"),0)
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM v_commercial_month WHERE month<='2026-11' AND actual_minor IS NULL"),0)
  self.assertGreater(self.scalar("SELECT COUNT(*) FROM v_commercial_month WHERE actual_minor=0"),0)
 def test_versions_and_bridge(self):
  for v in ["2026-09","2026-11"]:
   a,b,c=self.db.execute("SELECT SUM(closed_minor),SUM(forecast_minor),SUM(outlook_minor) FROM v_forecast_version WHERE version=?",(v,)).fetchone()
   expected=self.db.execute("SELECT SUM(net_minor) FROM fact_booking WHERE month BETWEEN '2026-01' AND ?",(v,)).fetchone()[0]
   self.assertEqual(a,expected);self.assertEqual(a+b,c)
  self.assertEqual(self.scalar("SELECT SUM(latest_estimate_minor) FROM v_commercial_month"),self.scalar("SELECT SUM(outlook_minor) FROM v_forecast_version WHERE version='2026-11'"))
 def test_pipeline_omissions_and_weighting(self):
  self.assertGreater(self.scalar("SELECT COUNT(*) FROM fact_pipeline WHERE category='Omitted'"),0)
  self.assertEqual(self.scalar("SELECT SUM(weighted_minor) FROM v_open_pipeline WHERE category='Omitted'"),0)
  self.assertEqual(self.scalar("SELECT SUM(weighted_minor) FROM v_open_pipeline WHERE close_month='2026-12'"),self.scalar("SELECT SUM((amount_minor*probability_pct+50)/100) FROM fact_pipeline WHERE close_month='2026-12' AND category<>'Omitted'"))
 def test_sip_targets_and_factors(self):
  rows=self.db.execute("SELECT * FROM v_sip").fetchall();self.assertEqual(len(rows),48)
  for r in rows:
   q=r["quota_minor"];self.assertGreater(q,0)
   b=(r["projected_minor"]*10000+q//2)//q
   f=0 if b<8000 else (b-8000)*5 if b<10000 else min(15000,10000+(b-10000)*2)
   self.assertEqual(r["projected_bps"],b);self.assertEqual(r["projected_factor_bps"],f)
   self.assertEqual(r["projected_payout_minor"],(r["target_bonus_minor"]*f+5000)//10000)
   self.assertEqual(r["earned_minor"] is None,r["quarter"]==4)
   if r["quarter"]<4:self.assertEqual(r["earned_minor"],r["projected_payout_minor"])
 def test_whitespace_not_purchase(self):
  self.assertGreater(self.scalar("SELECT COUNT(*) FROM v_whitespace"),0)
  self.assertEqual(self.scalar("SELECT COUNT(*) FROM v_whitespace w JOIN fact_booking b USING(rep_id,account_id,product_id) WHERE b.month BETWEEN '2026-01' AND '2026-11'"),0)
 def test_examples_execute(self):
  self.db.executescript((ROOT/"sql/examples.sql").read_text())
 def test_deterministic_seed_and_manifest(self):
  with connect() as other:
   create_demo(other);self.assertEqual(dataset(self.db),dataset(other))
  with tempfile.TemporaryDirectory() as d:
   m=export(self.db,Path(d))
   for name,detail in m["files"].items():self.assertEqual(hashlib.sha256((Path(d)/name).read_bytes()).hexdigest(),detail["sha256"])
 if __name__=="__main__":unittest.main()
