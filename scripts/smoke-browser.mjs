import {readFileSync, writeFileSync, mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
const chrome=process.env.CHROME;
if(!chrome)throw Error('Set CHROME to a Chrome or Chromium executable path.');
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const source=read('dist/shopfloor-insights.html');
const alternate=JSON.stringify(read('examples/alternate-headers.csv')).replace(/</g,'\\u003c');
const profile=JSON.stringify(read('examples/connectors/synthetic-test-station.json')).replace(/</g,'\\u003c');
const harness=`
(async()=>{
 const result=document.createElement('div');result.id='smoke-result';document.body.append(result);
 const assert=(value,msg)=>{if(!value)throw Error(msg);};
 const click=id=>document.getElementById(id).click();
 const change=(id,value)=>{const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('change'));};
 const load=async(id,text,name)=>{const el=document.getElementById(id),dt=new DataTransfer();dt.items.add(new File([text],name));el.files=dt.files;await el.onchange({target:el});};
 try{
  const baseline=summary.attempts,all=metricsCount();
  assert(all===8,'all KPI count');
  change('dashboard-preset','quality');assert(metricsCount()===5,'quality preset');assert(summary.attempts===baseline,'overview totals preserved');
  change('dashboard-preset','custom');const boxes=[...document.querySelectorAll('#dashboard-custom input')];for(const el of boxes)el.checked=el.value==='failed';boxes[0].dispatchEvent(new Event('change',{bubbles:true}));assert(metricsCount()===1,'custom selection');
  change('dashboard-preset','all');
  await load('map-file',${alternate},'synthetic.csv');assert(!document.getElementById('map-validate').disabled,'suggested fields ready');
  await load('map-profile',${profile},'connector.json');click('map-validate');assert(!document.getElementById('map-apply').disabled,'preflight passed');assert(summary.attempts===baseline,'preflight leaves prior data');
  change('map-outcome','');assert(document.getElementById('map-apply').disabled,'stale mapping barred');await load('map-profile',${profile},'connector.json');click('map-validate');click('map-apply');assert(summary.attempts===3,'mapped import');
  document.querySelector('#case-list button').click();assert(activeTrend.result.points.some(p=>p.kind==='high'),'synthetic drift');
  change('signal-period','2026-01-07');assert(document.getElementById('signal-detail').textContent.includes('ALIGNMENT'),'signal fault evidence');
  document.getElementById('hist-label').value='Smoke capture';click('hist-save');change('signal-period','2026-01-07');assert(document.getElementById('signal-detail').textContent.includes('Archived aggregate only'),'archive privacy');
  change('report-preset','shift');click('report-generate');assert(activeReport.sections.length===2,'preset report sections');assert(!document.getElementById('report-html').disabled,'report ready');
  result.textContent='SHOPFLOOR SMOKE PASS';
 }catch(e){result.textContent='SHOPFLOOR SMOKE FAIL: '+e.message;}
 function metricsCount(){return document.getElementById('metrics').children.length;}
})();
`;
const scratch=mkdtempSync(join(tmpdir(),'shopfloor-browser-'));
const html=join(scratch,'smoke.html');
const end=source.lastIndexOf('</body>');
if(end<0)throw Error('Built HTML has no closing body.');
// A report template inside the bundled JavaScript contains its own closing body tag.
writeFileSync(html,source.slice(0,end)+'<script>'+harness+'</script>'+source.slice(end));
const run=spawnSync(chrome,['--headless=new','--enable-logging=stderr','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+join(scratch,'profile'),'--virtual-time-budget=15000','--dump-dom',pathToFileURL(html).href],{encoding:'utf8',timeout:45000,maxBuffer:16*1024*1024,windowsHide:true});
const marker=run.stdout?.match(/<div id="smoke-result">([^<]*)<\/div>/)?.[1];
if(run.error||run.status!==0||marker!=='SHOPFLOOR SMOKE PASS')throw Error((marker||run.error?.message||'No browser marker')+'\n'+(run.stderr||'').slice(-1500));
console.log(marker);
