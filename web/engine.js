// Independent browser aggregation over the same fictional relational facts as SQLite.
// Monetary values are integer euro cents. No external services or credentials.
export const AS_OF='2026-11-30',CUT='2026-11';
export const PERIODS=Object.freeze({
 ytd:{label:'YTD · Jan–Nov',from:'2026-01',to:'2026-11'},
 q1:{label:'Q1 · Jan–Mar',from:'2026-01',to:'2026-03'},
 q2:{label:'Q2 · Apr–Jun',from:'2026-04',to:'2026-06'},
 q3:{label:'Q3 · Jul–Sep',from:'2026-07',to:'2026-09'},
 q4:{label:'Q4 to date · Oct–Nov',from:'2026-10',to:'2026-11'},
 nov:{label:'November',from:'2026-11',to:'2026-11'}
});
export const STAGES=['Discovery','Qualification','Proposal','Negotiation'];
export const DEAL_TYPES=['New business','Renewal','Expansion'];
const moneyKeys=['actual','op','py','contribution','gross','discount','latest','count'];
const total=()=>Object.fromEntries(moneyKeys.map(k=>[k,0]));
const sum=(rows,key)=>rows.reduce((a,r)=>a+(r[key]??0),0);
const band=(m,period)=>m>=period.from&&m<=period.to;
const pyMonth=m=>'2026'+m.slice(4);
const pair=(...v)=>v.join('|');
function add(r,delta){for(const k of moneyKeys)r[k]+=delta[k]??0;return r;}
const maxSafe=Number.MAX_SAFE_INTEGER;
function int(x,label){if(!Number.isSafeInteger(x)||x<0)throw Error('Invalid nonnegative integer: '+label);return x;}
function rounded(n,d){if(d<=0)throw Error('Positive denominator required.');return Number((BigInt(n)+BigInt(d)/2n)/BigInt(d));}
export function roundRatio(n,d,mult=10000){if(!d)return null;return Number((BigInt(n)*BigInt(mult)+BigInt(d)/2n)/BigInt(d));}
export function ratio(n,d){return d===0?null:n/d;}
export function formatMoney(cents,compact=false){
 if(cents===null||cents===undefined)return '—';
 return new Intl.NumberFormat('en-GB',{style:'currency',currency:'EUR',notation:compact?'compact':'standard',maximumFractionDigits:compact?1:0,minimumFractionDigits:0}).format(cents/100);
}
export function exactMoney(cents){return cents===null?'—':new Intl.NumberFormat('en-GB',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);}
export const pct=(x,digits=1)=>x===null||x===undefined?'—':(100*x).toFixed(digits)+'%';
export const signedMoney=x=>x>0?'+'+formatMoney(x):formatMoney(x);
export const factorBps=b=>b<8000?0:b<10000?(b-8000)*5:Math.min(15000,10000+(b-10000)*2);
export function payout(quota,credit,bonus){const bps=roundRatio(credit,quota);if(bps===null)return {bps:null,factor:null,payout:null};const factor=factorBps(bps);return {bps,factor,payout:roundRatio(bonus,10000,factor)};}
const expected={
 dim_month:['month','year','month_no','quarter'],dim_rep:['rep_id','rep_name','region','country'],dim_account:['account_id','account_name','segment','industry'],dim_product:['product_id','product_name','family'],
 fact_booking:['booking_id','month','rep_id','account_id','product_id','deal_type','gross_minor','discount_minor','net_minor','direct_cost_minor'],
 fact_plan:['month','rep_id','product_id','target_minor'],fact_forecast:['version','month','rep_id','product_id','forecast_minor'],
 fact_pipeline:['opportunity_id','snapshot_date','close_month','rep_id','account_id','product_id','deal_type','stage','category','probability_pct','amount_minor'],
 fact_incentive:['year','quarter','rep_id','target_bonus_minor']
};
function unique(rows,key,label){const map=new Map();for(const r of rows){const id=key(r);if(map.has(id))throw Error('Duplicate '+label);map.set(id,r);}return map;}
export function loadDemo(data){
 if(data?.synthetic!==true||data.schema_version!==1||data.as_of!==AS_OF||data.currency!=='EUR')throw Error('Only the bundled synthetic schema is accepted.');
 if(Object.keys(data.tables).sort().join()!==Object.keys(expected).sort().join())throw Error('Unexpected data tables.');
 const t={};for(const [name,cols] of Object.entries(expected)){const tbl=data.tables[name];if(tbl.columns.join()!==cols.join()||!Array.isArray(tbl.rows)||tbl.rows.length>50000)throw Error('Invalid table '+name);t[name]=tbl.rows.map(row=>{if(row.length!==cols.length)throw Error('Invalid row '+name);return Object.fromEntries(cols.map((c,i)=>[c,row[i]]));});}
 const months=unique(t.dim_month,r=>r.month,'month'),reps=unique(t.dim_rep,r=>r.rep_id,'seller'),products=unique(t.dim_product,r=>r.product_id,'product'),accounts=unique(t.dim_account,r=>r.account_id,'account');
 const requireFK=(m,k)=>{if(!m.has(k))throw Error('Broken relationship: '+k);};
 const checks=(r,month='month')=>{requireFK(months,r[month]);requireFK(reps,r.rep_id);if(r.product_id!==undefined)requireFK(products,r.product_id);if(r.account_id!==undefined)requireFK(accounts,r.account_id);};
 unique(t.fact_booking,r=>r.booking_id,'booking');unique(t.fact_pipeline,r=>r.opportunity_id,'opportunity');
 for(const r of t.fact_booking){checks(r);if(r.month>CUT||r.month<'2025-01'||!DEAL_TYPES.includes(r.deal_type))throw Error('Invalid booking date/type');for(const k of ['gross_minor','discount_minor','net_minor','direct_cost_minor'])int(r[k],k);if(!r.net_minor||r.gross_minor-r.discount_minor!==r.net_minor||r.direct_cost_minor>r.net_minor)throw Error('Booking arithmetic mismatch');}
 const plan=unique(t.fact_plan,r=>pair(r.month,r.rep_id,r.product_id),'plan grain'),forecast=unique(t.fact_forecast,r=>pair(r.version,r.month,r.rep_id,r.product_id),'forecast grain'),incentive=unique(t.fact_incentive,r=>pair(r.rep_id,r.quarter),'incentive grain');
 for(const r of t.fact_plan){checks(r);if(!r.month.startsWith('2026-')||int(r.target_minor,'quota')===0)throw Error('Invalid operating plan.');}
 for(const r of t.fact_forecast){checks(r);if(!['2026-09',CUT].includes(r.version)||r.month<=r.version||!plan.has(pair(r.month,r.rep_id,r.product_id)))throw Error('Invalid forecast version');int(r.forecast_minor,'forecast');}
 for(const rep of reps.keys())for(const product of products.keys())for(let m=1;m<=12;m++){const month='2026-'+String(m).padStart(2,'0');if(!plan.has(pair(month,rep,product)))throw Error('Incomplete operating plan');for(const v of ['2026-09',CUT])if(month>v&&!forecast.has(pair(v,month,rep,product)))throw Error('Incomplete remaining forecast');}
 for(const r of t.fact_pipeline){checks(r,'close_month');if(r.snapshot_date!==AS_OF||r.close_month<=CUT||!STAGES.includes(r.stage)||!['Commit','Upside','Pipeline','Omitted'].includes(r.category)||!DEAL_TYPES.includes(r.deal_type)||r.probability_pct>100||int(r.amount_minor,'pipeline')===0)throw Error('Invalid pipeline');int(r.probability_pct,'probability');}
 for(const r of t.fact_incentive){requireFK(reps,r.rep_id);if(r.year!==2026||![1,2,3,4].includes(r.quarter)||!int(r.target_bonus_minor,'bonus'))throw Error('Invalid bonus');}
 for(const rep of reps.keys())for(let q=1;q<=4;q++)if(!incentive.has(pair(rep,q)))throw Error('Incomplete incentive plan');
 const cubes=new Map(),cube=(m,r,p)=>{const key=pair(m,r,p);if(!cubes.has(key))cubes.set(key,{month:m,rep_id:r,product_id:p,...total()});return cubes.get(key);};
 for(const r of t.fact_plan)cube(r.month,r.rep_id,r.product_id).op=r.target_minor;
 for(const r of t.fact_booking){const c=cube(pyMonth(r.month),r.rep_id,r.product_id);if(r.month.startsWith('2025'))c.py+=r.net_minor;else add(c,{actual:r.net_minor,contribution:r.net_minor-r.direct_cost_minor,gross:r.gross_minor,discount:r.discount_minor,count:1});}
 for(const c of cubes.values()){c.latest=c.month<=CUT?c.actual:forecast.get(pair(CUT,c.month,c.rep_id,c.product_id)).forecast_minor;if(Object.values(c).some(v=>typeof v==='number'&&(!Number.isSafeInteger(v)||v>maxSafe)))throw Error('Unsafe arithmetic');}
 return {t,months,reps,products,accounts,plan,forecast,incentive,cubes:[...cubes.values()].sort((a,b)=>pair(a.month,a.rep_id,a.product_id).localeCompare(pair(b.month,b.rep_id,b.product_id)))};
}
export function repMatch(model,r,f={}){const rep=model.reps.get(r.rep_id);return (!f.region||rep.region===f.region)&&(!f.country||rep.country===f.country)&&(!f.rep||r.rep_id===f.rep);}
export function match(model,r,f={}){return repMatch(model,r,f)&&(!f.product||r.product_id===f.product);}
function group(rows,key,label){const out=new Map();for(const r of rows){const id=key(r);if(!out.has(id))out.set(id,{id,label:label(id),...total()});add(out.get(id),r);}return [...out.values()];}
export function performance(model,period='ytd',f={}){
 const p=PERIODS[period];if(!p)throw Error('Unknown closed period');
 const scope=model.cubes.filter(r=>match(model,r,f)),rows=scope.filter(r=>band(r.month,p)),t=rows.reduce(add,total());
 const byRep=group(rows,r=>r.rep_id,id=>model.reps.get(id).rep_name);
 const byProduct=group(rows,r=>r.product_id,id=>model.products.get(id).product_name);
 const byRegion=group(rows,r=>model.reps.get(r.rep_id).region,id=>id);
 const monthly=group(scope.filter(r=>r.month<=CUT),r=>r.month,id=>id).map(r=>({...r,month:r.id}));
 const fy=scope.reduce(add,total()),remaining=Math.max(0,fy.op-fy.actual),remainingForecast=fy.latest-fy.actual;
 const version=(v)=>scope.reduce((a,c)=>{const x=c.month<=v?c.actual:model.forecast.get(pair(v,c.month,c.rep_id,c.product_id)).forecast_minor;return a+x;},0);
 const vOld=version('2026-09'),replacement=sum(scope.filter(c=>c.month>'2026-09'&&c.month<=CUT).map(c=>({delta:c.actual-model.forecast.get(pair('2026-09',c.month,c.rep_id,c.product_id)).forecast_minor})),'delta');
 const refresh=sum(scope.filter(c=>c.month>CUT).map(c=>({delta:c.latest-model.forecast.get(pair('2026-09',c.month,c.rep_id,c.product_id)).forecast_minor})),'delta');
 const pipe=model.t.fact_pipeline.filter(r=>match(model,r,f)),eligible=pipe.filter(r=>r.category!=='Omitted'),dec=eligible.filter(r=>r.close_month==='2026-12');
 const weighted=r=>roundRatio(r.amount_minor,100,r.probability_pct);
 const pipeline={gross:sum(dec,'amount_minor'),weighted:dec.reduce((a,r)=>a+weighted(r),0),count:dec.length,omitted:pipe.filter(r=>r.close_month==='2026-12'&&r.category==='Omitted').length,
  stages:STAGES.map(stage=>{const z=dec.filter(r=>r.stage===stage);return {stage,n:z.length,gross:sum(z,'amount_minor'),weighted:z.reduce((a,r)=>a+weighted(r),0)};}),
  months:[...new Set(pipe.map(r=>r.close_month))].sort().map(month=>{const z=eligible.filter(x=>x.close_month===month);return {month,n:z.length,gross:sum(z,'amount_minor'),weighted:z.reduce((a,r)=>a+weighted(r),0)};})};
 if(vOld+replacement+refresh!==fy.latest)throw Error('Forecast bridge fails reconciliation.');
 const deals=model.t.fact_booking.filter(r=>r.month.startsWith('2026')&&band(r.month,p)&&match(model,r,f)),mix=DEAL_TYPES.map(type=>{const z=deals.filter(r=>r.deal_type===type);return {type,bookings:sum(z,'net_minor'),count:z.length};});
 if(sum(mix,'bookings')!==t.actual)throw Error('Deal mix fails reconciliation.');
 return {period:p,filters:f,t,byRep,byProduct,byRegion,monthly,fy,remaining,remainingForecast,version:{old:vOld,replacement,refresh,current:fy.latest},pipeline,mix};
}
export function customerAnalysis(model,period='ytd',f={}){
 const p=PERIODS[period],all=model.t.fact_booking.filter(r=>repMatch(model,r,f)),rows=all.filter(r=>match(model,r,f)&&band(pyMonth(r.month),p)),map=new Map();
 for(const r of rows){let cell=map.get(r.account_id);if(!cell){const a=model.accounts.get(r.account_id);cell={...a,actual:0,py:0,contribution:0,lines:0};map.set(r.account_id,cell);}if(r.month.startsWith('2026')){cell.actual+=r.net_minor;cell.contribution+=r.net_minor-r.direct_cost_minor;cell.lines++;}else cell.py+=r.net_minor;}
 const active=new Map(),purchased=new Set();for(const r of all){active.set(pair(r.rep_id,r.account_id),{rep_id:r.rep_id,account_id:r.account_id});if(r.month.startsWith('2026'))purchased.add(pair(r.rep_id,r.account_id,r.product_id));}
 const whitespace=[];for(const a of active.values())for(const product of model.products.values()){if(f.product&&product.product_id!==f.product)continue;if(!purchased.has(pair(a.rep_id,a.account_id,product.product_id)))whitespace.push({...a,product_id:product.product_id,...model.accounts.get(a.account_id),rep_name:model.reps.get(a.rep_id).rep_name,product_name:product.product_name});}
 const accounts=[...map.values()].sort((a,b)=>b.actual-a.actual||a.account_id.localeCompare(b.account_id));
 const actual=sum(accounts,'actual'),prev=sum(accounts,'py');
 const segments=[...new Set([...model.accounts.values()].map(a=>a.segment))].sort().map(segment=>{const z=accounts.filter(a=>a.segment===segment);return {segment,actual:sum(z,'actual'),py:sum(z,'py'),active:z.filter(a=>a.actual>0).length};});
 return {accounts,whitespace,actual,prev,top5:sum(accounts.slice(0,5),'actual'),active:accounts.filter(a=>a.actual>0).length,segments};
}
export function sip(model,quarter='all',f={}){
 if(!['all','1','2','3','4'].includes(quarter))throw Error('Invalid SIP quarter');
 const groups=new Map();for(const r of model.cubes){if(!repMatch(model,r,f))continue;const q=model.months.get(r.month).quarter,key=pair(r.rep_id,q);if(quarter!=='all'&&String(q)!==quarter)continue;if(!groups.has(key))groups.set(key,{rep_id:r.rep_id,quarter:q,actual:0,quota:0,projected:0});const g=groups.get(key);g.actual+=r.actual;g.quota+=r.op;g.projected+=r.latest;}
 const rows=[...groups.values()].map(g=>{const bonus=model.incentive.get(pair(g.rep_id,g.quarter)).target_bonus_minor,a=payout(g.quota,g.actual,bonus),p=payout(g.quota,g.projected,bonus);
  return {...g,rep_name:model.reps.get(g.rep_id).rep_name,bonus,actual_bps:a.bps,projected_bps:p.bps,actual_factor_bps:a.factor,projected_factor_bps:p.factor,earned:g.quarter<4?a.payout:null,projected_payout:p.payout,status:g.quarter<4?'Closed quarter':'Open quarter — estimate only'};}).sort((a,b)=>a.quarter-b.quarter||a.rep_id.localeCompare(b.rep_id));
 return {rows,earned:sum(rows,'earned'),projected:sum(rows,'projected_payout'),target:sum(rows,'bonus'),open:sum(rows.filter(r=>r.quarter===4),'projected_payout'),closedN:rows.filter(r=>r.quarter<4).length};
}
export function csv(columns,rows){const escape=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return [columns,...rows].map(r=>r.map(escape).join(',')).join('\n')+'\n';}
export function dataCSV(model,name){const columns=expected[name];if(!columns)throw Error('Unknown table');return csv(columns,model.t[name].map(r=>columns.map(k=>r[k])));}
