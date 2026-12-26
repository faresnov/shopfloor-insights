import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {FIELDS,parseCSV} from './analytics.mjs';
import {periodSeries,pSignals} from './history.mjs';
import {suggestColumns,profileMapping,readConnector,dashboardSelection,reportSelection,signalDetail,KPI_KEYS} from './workspace.mjs';
const headers=['Event ID','Recorded at','Production line','SKU','Serial number','Result','Fault code'];
const indices=Object.fromEntries(FIELDS.map((f,i)=>[f,i]));
const mapping=Object.fromEntries(FIELDS.map((f,i)=>[f,headers[i]]));
test('conservative browser mapping supports realistic headers without selecting ambiguity',()=>{
 assert.deepEqual(suggestColumns(headers),indices);
 const ambiguous=suggestColumns([...headers,'attempt_id']);
 assert.equal(ambiguous.attempt_id,null);
 assert.equal(suggestColumns(['Other']).unit_id,null);
});
test('connector accepts CLI mapping or versioned data-only profile and detects schema drift',()=>{
 assert.deepEqual(profileMapping(headers,indices),mapping);
 assert.deepEqual(readConnector(JSON.stringify(mapping),headers),indices);
 assert.deepEqual(readConnector(JSON.stringify({schema:1,kind:'shopfloor-connector',name:'Synthetic source',mapping}),headers),indices);
 assert.throws(()=>readConnector(JSON.stringify(mapping),headers.slice(1)));
 assert.throws(()=>readConnector(JSON.stringify({...mapping,outcome:headers[0]}),headers));
 assert.throws(()=>readConnector(JSON.stringify({schema:1,kind:'shopfloor-connector',name:'Unsafe',mapping,script:'alert(1)'}),headers));
 assert.throws(()=>readConnector(JSON.stringify({...mapping,extra:'x'}),headers));
});
test('dashboard choices remain presentation-only and presets are isolated',()=>{
 assert.deepEqual(dashboardSelection('all'),KPI_KEYS);
 assert.deepEqual(dashboardSelection('custom',['failed','attempts']),['attempts','failed']);
 assert.throws(()=>dashboardSelection('custom',[]));
 assert.throws(()=>dashboardSelection('custom',['unknown']));
 assert.throws(()=>dashboardSelection('custom',['failed','failed']));
 assert.deepEqual(reportSelection('quality'),['kpi','pareto','trend']);
 const p=reportSelection('shift');p.push('trend');assert.deepEqual(reportSelection('shift'),['kpi','pareto']);
 assert.throws(()=>reportSelection('unknown'));
});
test('signal investigation respects current line, period, and archive privacy',()=>{
 const csv=FIELDS.join(',')+'\n'+[
 'a,2026-01-01T00:00:00Z,A,X,u1,FAIL,F1',
 'b,2026-01-01T01:00:00Z,B,X,u2,FAIL,F2',
 'c,2026-01-02T00:00:00Z,A,X,u3,PASS,'
 ].join('\n');
 const {records}=parseCSV(csv),filters={line:'A'},rows=periodSeries(records,filters,'day');
 const trend={grain:'day',result:pSignals(rows)};
 const live=signalDetail(trend,'2026-01-01',records,filters);
 assert.deepEqual(live.raw.pareto.map(x=>x.fault),['F1']);
 assert.deepEqual(Object.keys(live.raw.byLine),['A']);
 assert.equal(signalDetail(trend,'2026-01-01',null).raw,null);
 assert.throws(()=>signalDetail(trend,'2026-01-01',records));
 assert.throws(()=>signalDetail(trend,'2026-02-01',records,filters));
});

test('the published synthetic connector matches its CSV fixture and CLI mapping',()=>{
 const csv=readFileSync(new URL('../examples/alternate-headers.csv',import.meta.url),'utf8');
 const header=['Result','Station','Serial','Event','Recorded','Sku','Fault, if any','Notes'];
 const profile=readFileSync(new URL('../examples/connectors/synthetic-test-station.json',import.meta.url),'utf8');
 const plain=readFileSync(new URL('../examples/alternate-mapping.json',import.meta.url),'utf8');
 const m=readConnector(profile,header);
 assert.deepEqual(m,readConnector(plain,header));
 assert.deepEqual(m,suggestColumns(header));
 assert.ok(csv.includes('F-1, generic'));
});