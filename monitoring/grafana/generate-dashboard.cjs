const fs = require('node:fs');
const path = require('node:path');
const datasource = { type: 'prometheus', uid: 'prometheus' };
const specs = [
  ['Instancias disponibles', 'stat', 'sum(up{job="resiliencelab",replica!=""})', 'short'],
  ['Solicitudes exitosas', 'stat', 'sum(resiliencelab_http_requests_total{outcome="success"}) or vector(0)', 'short'],
  ['Solicitudes fallidas', 'stat', 'sum(resiliencelab_http_requests_total{outcome="failure"}) or vector(0)', 'short'],
  ['Solicitudes por segundo / instancia', 'timeseries', 'sum by(instance_id)(rate(resiliencelab_http_requests_total[1m]))', 'reqps'],
  ['Latencia media', 'timeseries', 'sum by(instance_id)(rate(resiliencelab_http_request_duration_seconds_sum[1m])) / sum by(instance_id)(rate(resiliencelab_http_request_duration_seconds_count[1m]))', 's'],
  ['Latencia p95', 'timeseries', 'histogram_quantile(0.95,sum by(le,instance_id)(rate(resiliencelab_http_request_duration_seconds_bucket[1m])))', 's'],
  ['Errores por estado HTTP', 'timeseries', 'sum by(status_code)(rate(resiliencelab_http_requests_total{outcome="failure"}[1m]))', 'reqps'],
  ['Disponibilidad de instancias', 'timeseries', 'up{job="resiliencelab"}', 'short'],
  ['Conexion PostgreSQL', 'timeseries', 'resiliencelab_database_up', 'short'],
  ['Memoria del proceso Node.js', 'timeseries', 'process_resident_memory_bytes{job="resiliencelab"}', 'bytes'],
  ['CPU del proceso Node.js (nucleos)', 'timeseries', 'rate(process_cpu_seconds_total{job="resiliencelab"}[1m])', 'short'],
  ['Pool de conexiones PostgreSQL', 'timeseries', 'resiliencelab_pool_connections', 'short'],
  ['Comparacion k6: solicitudes por segundo', 'bargauge', 'max by(scenario,replicas)(resiliencelab_benchmark_requests_per_second)', 'reqps'],
  ['Comparacion k6: latencia media', 'bargauge', 'max by(scenario,replicas)(resiliencelab_benchmark_latency_mean_ms)', 'ms'],
  ['Comparacion k6: latencia p95', 'bargauge', 'max by(scenario,replicas)(resiliencelab_benchmark_latency_p95_ms)', 'ms'],
  ['Comparacion k6: proporcion de errores', 'bargauge', 'max by(scenario,replicas)(resiliencelab_benchmark_error_rate)', 'percentunit'],
  ['Ultimo evento por tipo (fecha real)', 'table', 'max by(event)(resiliencelab_lab_event_timestamp_seconds)*1000', 'dateTimeAsLocal'],
];
let y=0;
const panels=specs.map(([title,type,expr,unit],i)=>{
  const stat=type==='stat';
  const x=stat?i*8:(i-3)%2*12;
  if(i===3)y=5; else if(i>3&&(i-3)%2===0)y+=8;
  return { id:i+1,title,type,datasource,gridPos:{x,y:stat?0:y,w:stat?8:12,h:stat?5:8},
    targets:[{refId:'A',expr,legendFormat:type==='bargauge'?'{{scenario}} / {{replicas}} replicas':i===7?'{{replica}}':i===11?'{{instance_id}} / {{state}}':i===6?'HTTP {{status_code}}':'{{instance_id}}',instant:['bargauge','table'].includes(type),format:type==='table'?'table':'time_series'}],
    fieldConfig:{defaults:{unit,min:0,color:{mode:'palette-classic'},custom:type==='timeseries'?{drawStyle:'line',lineInterpolation:'linear',fillOpacity:8}:{}},overrides:[]},
    options:stat?{colorMode:'value',graphMode:'none',reduceOptions:{calcs:['lastNotNull'],fields:'',values:false}}:type==='bargauge'?{orientation:'horizontal',displayMode:'gradient',showUnfilled:true,reduceOptions:{calcs:['lastNotNull'],fields:'',values:false}}:{legend:{displayMode:'list',placement:'bottom'},tooltip:{mode:'multi'}}
  };
});
const dashboard={uid:'resiliencelab-mvp',title:'ResilienceLab - Resiliencia y escalabilidad',schemaVersion:39,version:2,refresh:'5s',timezone:'browser',tags:['ResilienceLab','seccion-2'],time:{from:'now-30m',to:'now'},panels,annotations:{list:[{name:'Eventos reales del laboratorio',type:'dashboard',enable:true,hide:false,iconColor:'#e0a93b',datasource:{type:'grafana',uid:'-- Grafana --'},target:{limit:100,matchAny:false,tags:['resiliencelab'],type:'tags'}}]}};
fs.writeFileSync(path.join(__dirname,'dashboards/resiliencelab.json'),JSON.stringify(dashboard,null,2)+'\n');
