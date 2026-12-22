"""Generate an independent, deterministic commercial warehouse and its browser/BI exports."""
from __future__ import annotations
import argparse
import csv
import hashlib
import json
import random
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AS_OF = "2026-11-30"
SEED = 27021
TABLES = ("dim_month","dim_rep","dim_account","dim_product","fact_booking","fact_plan","fact_forecast","fact_pipeline","fact_incentive")
VIEWS = ("v_commercial_month","v_forecast_version","v_open_pipeline","v_sip","v_whitespace")

def connect(path=":memory:"):
    con=sqlite3.connect(path)
    con.row_factory=sqlite3.Row
    con.executescript((ROOT/"sql/schema.sql").read_text())
    return con

def create_demo(con:sqlite3.Connection):
    rng=random.Random(SEED)
    cents=lambda euros:int(euros)*100
    months=[(f"{year}-{m:02d}",year,m,(m-1)//3+1) for year in (2025,2026,2027) for m in range(1,4 if year==2027 else 13)]
    reps=[(f"R{i:02d}",f"Fictional seller {i:02d}",r,c) for i,(r,c) in enumerate(
        [("France","France")]*3+[("Benelux","Belgium"),("Benelux","Netherlands"),("Benelux","Luxembourg")]+[("DACH","Germany"),("DACH","Austria"),("DACH","Switzerland")]+[("Nordics","Sweden"),("Nordics","Denmark"),("Nordics","Finland")],1)]
    products=[("P01","Market insights","Subscriptions"),("P02","Consumer analytics","Subscriptions"),("P03","Data platform","Technology"),("P04","Advisory projects","Services"),("P05","Training & enablement","Services")]
    segments=["Enterprise","Mid-market","Strategic"]
    industries=["Manufacturing","Retail","Technology","Consumer services","Wholesale"]
    accounts=[]; ownership={}
    for rep,*_ in reps:
        for _ in range(8):
            n=len(accounts)+1;a=f"A{n:03d}";accounts.append((a,f"Fictional account {n:03d}",rng.choice(segments),rng.choice(industries)));ownership.setdefault(rep,[]).append(a)
    for table,rows in (("dim_month",months),("dim_rep",reps),("dim_account",accounts),("dim_product",products)):
        con.executemany(f"INSERT INTO {table} VALUES ({','.join('?' for _ in rows[0])})",rows)

    # Use each seller's portfolio and product mix, with deliberately variable attainment.
    # All quotas are generated before bookings, independent of real employer records.
    plan=[]; target={}
    seasonal=[.84,.89,.99,.93,1.02,1.08,.96,.84,1.04,1.08,1.12,1.30]
    bases=[42000,31000,29000,22000,13000]
    rep_scale={r[0]:rng.uniform(.76,1.28) for r in reps}
    rep_performance={r[0]:rng.uniform(.72,1.18) for r in reps}
    for m in range(1,13):
        month=f"2026-{m:02d}"
        for rep,*_ in reps:
            for (product,*_),base in zip(products,bases):
                quota=cents(round(base*seasonal[m-1]*rep_scale[rep]*rng.uniform(.94,1.06)/100)*100)
                plan.append((month,rep,product,quota));target[month,rep,product]=quota
    con.executemany("INSERT INTO fact_plan VALUES(?,?,?,?)",plan)
    bookings=[]
    types=["New business","Renewal","Expansion"]
    for year in (2025,2026):
        for m in range(1,13 if year==2025 else 12):
            month=f"{year}-{m:02d}";reference=f"2026-{m:02d}"
            for rep,*_ in reps:
                for product,*_ in products:
                    plan_minor=target[reference,rep,product]
                    ratio=rep_performance[rep]*rng.uniform(.43,1.5)*(.89 if year==2025 else 1)
                    net=round(plan_minor*ratio/100)*100
                    if rng.random()<.09:continue # actual zero is distinct from missing future actual
                    n=1+(rng.random()<.65)
                    portions=[net] if n==1 else [round(net*rng.uniform(.3,.7)/100)*100,0]
                    if n==2:portions[1]=net-portions[0]
                    for line in portions:
                        if line<=0:continue
                        discount=rng.randint(0,18)
                        gross=(line*100+(100-discount)//2)//(100-discount)
                        direct=(line*rng.randint(24,53)+50)//100
                        bookings.append((f"B{len(bookings)+1:05}",month,rep,rng.choice(ownership[rep]),product,rng.choices(types,[25,48,27])[0],gross,gross-line,line,direct))
    con.executemany("INSERT INTO fact_booking VALUES(?,?,?,?,?,?,?,?,?,?)",bookings)
    forecasts=[]
    # Earlier forecasts deliberately frozen; their generator does not use future actual bookings.
    for v in ("2026-09","2026-11"):
        for month,rep,product,op in plan:
            if month>v:
                forecasts.append((v,month,rep,product,round(op*rep_performance[rep]*rng.uniform(.78,1.12)/100)*100))
    con.executemany("INSERT INTO fact_forecast VALUES(?,?,?,?,?)",forecasts)
    pipeline=[]
    for rep,*_ in reps:
        for _ in range(26):
            close=rng.choices(["2026-12","2027-01","2027-02","2027-03"],[38,25,22,15])[0]
            i=rng.choices(range(4),[24,28,28,20])[0]
            stage=["Discovery","Qualification","Proposal","Negotiation"][i]
            cat="Omitted" if rng.random()<.055 else ["Pipeline","Pipeline","Upside","Commit"][i]
            p=[20,40,65,85][i]
            pipeline.append((f"O{len(pipeline)+1:04}",AS_OF,close,rep,rng.choice(ownership[rep]),rng.choice(products)[0],rng.choice(types),stage,cat,p,cents(rng.randint(8,105)*1000)))
    con.executemany("INSERT INTO fact_pipeline VALUES(?,?,?,?,?,?,?,?,?,?,?)",pipeline)
    incentives=[(2026,q,rep, cents(4500+250*(int(rep[1:])%5))) for rep,*_ in reps for q in range(1,5)]
    con.executemany("INSERT INTO fact_incentive VALUES(?,?,?,?)",incentives)
    con.executescript((ROOT/"sql/views.sql").read_text())
    con.commit()

def validate(con):
    assert not con.execute("PRAGMA foreign_key_check").fetchall()
    assert con.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
    assert not con.execute("SELECT 1 FROM v_commercial_month WHERE latest_estimate_minor IS NULL").fetchone()
    assert not con.execute("SELECT 1 FROM v_forecast_version WHERE outlook_minor IS NULL").fetchone()
    assert not con.execute("SELECT 1 FROM fact_booking WHERE month>'2026-11'").fetchone()
    assert con.execute("SELECT SUM(actual_minor) FROM v_commercial_month").fetchone()[0]==con.execute("SELECT SUM(net_minor) FROM fact_booking WHERE month BETWEEN '2026-01' AND '2026-11'").fetchone()[0]
    assert con.execute("SELECT COUNT(*) FROM fact_plan").fetchone()[0]==12*12*5
    assert con.execute("SELECT COUNT(*) FROM v_sip").fetchone()[0]==12*4

def dataset(con):
    out={"schema_version":1,"synthetic":True,"as_of":AS_OF,"currency":"EUR","seed":SEED,"tables":{}}
    # All tables are compact arrays with stable sorting; no actual identifiers.
    for name in TABLES:
        cur=con.execute(f"SELECT * FROM {name} ORDER BY 1,2,3")
        out["tables"][name]={"columns":[d[0] for d in cur.description],"rows":[list(row) for row in cur]}
    return out

def export(con, output, web_path=None):
    output.mkdir(parents=True,exist_ok=True)
    manifest={"synthetic":True,"snapshot_date":AS_OF,"seed":SEED,"files":{}}
    for name in (*TABLES,*VIEWS):
        cur=con.execute(f"SELECT * FROM {name} ORDER BY 1,2,3")
        p=output/(name+".csv")
        with p.open("w",newline="",encoding="utf-8") as f:
            writer=csv.writer(f);writer.writerow([d[0] for d in cur.description]);writer.writerows(cur)
        manifest["files"][p.name]={"sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"rows":con.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0]}
    (output/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    if web_path:
        web_path.parent.mkdir(parents=True,exist_ok=True)
        d=dataset(con)
        bookings=d["tables"].pop("fact_booking")
        imports=[]
        for year in ("2025","2026"):
            part=[r for r in bookings["rows"] if r[1].startswith(year)]
            path=web_path.with_name(f"demo-bookings-{year}.js")
            path.write_text(f"// Generated synthetic booking lines ({year}).\nexport const rows = "+json.dumps(part,separators=(",",":"),ensure_ascii=True)+";\n")
            imports.append(f'import {{rows as rows{year}}} from "./{path.name}?v=1";')
        web_path.write_text("// Generated by tools/build.py; fully fictional data.\n"+"\n".join(imports)+"\nexport const demo = "+json.dumps(d,separators=(",",":"),ensure_ascii=True)+";\ndemo.tables.fact_booking = {columns:"+json.dumps(bookings["columns"],separators=(",",":"))+",rows:[...rows2025,...rows2026]};\n")
    return manifest

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--output",type=Path,default=ROOT/"out")
    p.add_argument("--web",type=Path,help="Generate the JavaScript fixture for the offline demo")
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    db=args.output/"commercial.sqlite"
    if db.exists():raise SystemExit("Output database already exists; choose a new output folder.")
    with connect(db) as con:
        create_demo(con);validate(con);m=export(con,args.output,args.web)
    print(json.dumps(m,indent=2))
if __name__=="__main__":main()
