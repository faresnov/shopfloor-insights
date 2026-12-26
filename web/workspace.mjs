import {FIELDS,filterRecords,summarize} from './analytics.mjs';
import {periodKey} from './history.mjs';

// Same conservative suggestions as the source CLI. The operator confirms every mapping.
const profileAliases={
 attempt_id:['attempt id','event','event id','test attempt id'],
 timestamp:['recorded','recorded at','test timestamp','event time'],
 line:['production line','station','line id'],
 variant:['sku','product variant','part number'],
 unit_id:['serial','serial number','unit serial','unit id'],
 outcome:['result','test result','pass/fail'],
 fault:['fault code','fault, if any','failure reason','reason']
};
const profileKey=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const profileObject=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
export function suggestColumns(header){
 const matches=Object.fromEntries(FIELDS.map(f=>[f,header.map((h,i)=>[h,i]).filter(([h])=>[f,...profileAliases[f]].some(a=>profileKey(a)===profileKey(h))).map(([,i])=>i)]));
 const counts=new Map();
 for(const ids of Object.values(matches))for(const i of ids)counts.set(i,(counts.get(i)||0)+1);
 return Object.fromEntries(FIELDS.map(f=>[f,matches[f].length===1&&counts.get(matches[f][0])===1?matches[f][0]:null]));
}
export function profileMapping(header,indices){
 if(!profileObject(indices)||FIELDS.some(f=>!Number.isInteger(indices[f])||indices[f]<0||indices[f]>=header.length)||new Set(FIELDS.map(f=>indices[f])).size!==FIELDS.length)throw Error('Choose seven distinct source columns.');
 return Object.fromEntries(FIELDS.map(f=>[f,header[indices[f]]]));
}
// Plain mappings are interchangeable with the Python CLI; a declarative wrapper is
// optional for sharing named, versioned community connector profiles.
export function readConnector(text,header){
 const obj=JSON.parse(text);
 if(!profileObject(obj))throw Error('Expected a mapping JSON object.');
 let mapping=obj;
 if(Object.hasOwn(obj,'schema')){
  if(obj.schema!==1||obj.kind!=='shopfloor-connector'||typeof obj.name!=='string'||!obj.name.trim()||obj.name.length>100||Object.keys(obj).some(k=>!['schema','kind','name','mapping'].includes(k)))throw Error('Unsupported connector profile.');
  mapping=obj.mapping;
 }
 if(!profileObject(mapping)||Object.keys(mapping).length!==FIELDS.length||Object.keys(mapping).some(k=>!FIELDS.includes(k)))throw Error('Mapping must contain exactly the seven canonical fields.');
 const indices=Object.fromEntries(FIELDS.map(f=>[f,typeof mapping[f]==='string'?header.indexOf(mapping[f]):-1]));
 profileMapping(header,indices);
 return indices;
}
export const KPI_KEYS=['attempts','unique_units','first_pass_pct','latest_pass_pct','attempt_pass_pct','retested_units','passed','failed'];
const dashboardPresets={all:KPI_KEYS,quality:['first_pass_pct','latest_pass_pct','attempt_pass_pct','failed','retested_units'],production:['attempts','unique_units','passed','failed']};
export function dashboardSelection(preset,custom=[]){
 const keys=preset==='custom'?custom:dashboardPresets[preset];
 if(!Array.isArray(keys)||!keys.length||keys.some(k=>!KPI_KEYS.includes(k))||new Set(keys).size!==keys.length)throw Error('Choose at least one distinct, supported KPI.');
 return KPI_KEYS.filter(k=>keys.includes(k));
}
const reportPresets={shift:['kpi','pareto'],quality:['kpi','pareto','trend'],equipment:['spc','oee']};
export function reportSelection(preset){
 if(!Object.hasOwn(reportPresets,preset))throw Error('Unknown report preset.');
 return [...reportPresets[preset]];
}
// Drill-down uses exactly the same filter and period definition as the live trend.
// Archived captures contain counts only and must never be joined to a new import.
export function signalDetail(trend,period,records,filters={},dayStart=7){
 const p=trend?.result?.points?.find(item=>item.period===period);
 if(!p)throw Error('Choose an observed period.');
 const detail={point:p,baseline:trend.result.p0,raw:null};
 if(records==null)return detail;
 const selected=filterRecords(records,filters).filter(r=>periodKey(r.time,trend.grain)===period);
 const summary=summarize(selected,{},dayStart);
 if(summary.attempts!==p.attempts||summary.unique_units!==p.units||summary.failed!==p.failed||summary.unique_units-summary.first_pass_units!==p.firstFailed)throw Error('Current data no longer matches this trend. Refresh before investigating.');
 detail.raw={byLine:summary.by_line,byVariant:summary.by_variant,pareto:summary.pareto};
 return detail;
}
