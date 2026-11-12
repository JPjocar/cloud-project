const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const artifacts=path.join(root,'artifacts');
const rows=JSON.parse(fs.readFileSync(path.join(artifacts,'results.json'),'utf8'));
const files=fs.readdirSync(artifacts);
const lookup=new Map();
for(const name of files.filter(n=>n.endsWith('.json'))){
  try { const data=JSON.parse(fs.readFileSync(path.join(artifacts,name),'utf8')); if(typeof data.rps==='number')lookup.set(data.created_at,name); }catch{}
}
const fmt=n=>Number(n).toFixed(2);
const report=[
  '# Resultados medidos de ResilienceLab',
  '',
  'Fecha de la sesión: 12 de noviembre de 2026, America/Lima. Las tablas se generan desde los archivos exportados; no contienen valores simulados.',
  '',
  '## Ejecuciones k6',
  '',
  'La comparación de capacidad usa `/api/courses`, 10 usuarios virtuales, pausa de 50 ms y 20 segundos por ejecución. Se hicieron dos repeticiones con cada topología, en orden 1–3–3–1. La degradación utiliza el mismo endpoint de lectura protegido con 0 y 250 ms de demora; la prueba de caída mantiene tráfico durante 35 segundos.',
  '',
  '| Escenario | Réplicas | Solicitudes | RPS | Media ms | p95 ms | Errores % | Archivo original |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
];
for(const r of rows){const s=r.summary;const name=lookup.get(s.created_at);report.push(`| ${r.scenario} | ${r.replicas} | ${s.requests} | ${fmt(s.rps)} | ${fmt(s.mean_ms)} | ${fmt(s.p95_ms)} | ${fmt(s.error_rate*100)} | ${name?`[JSON](../artifacts/${name})`:'results.json'} |`);}
report.push('','## Muestras de recursos de backend','','Suma de los procesos/contenedores de backend presentes en cada muestra de `docker stats`. La CPU es un promedio de las muestras agregadas; la memoria es el máximo de esas muestras agregadas, no un pico continuo. No incluye el generador, PostgreSQL, monitoreo ni toda la sobrecarga de Docker/WSL2.','','| Ejecución | Réplicas | Muestras | CPU media muestreada % | Memoria máxima muestreada MiB |','| --- | --- | --- | --- | --- |');
const resourceRows=[];
for(const file of files.filter(n=>n.startsWith('baseline-')&&n.endsWith('-resources.csv')).sort()){
  const csv=fs.readFileSync(path.join(artifacts,file),'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  const groups=new Map();
  for(const line of csv.slice(1)){
    const cells=[...line.matchAll(/"((?:[^"]|"")*)"/g)].map(m=>m[1].replaceAll('""','"'));
    if(!cells[1]?.startsWith('resiliencelab-backend-'))continue;
    const memory=cells[3].split('/')[0].trim().match(/^([\d.]+)\s*(\w+)/);
    const factors={B:1/1048576,KiB:1/1024,MiB:1,GiB:1024};
    const g=groups.get(cells[0])||{cpu:0,memory:0};
    g.cpu+=parseFloat(cells[2]);g.memory+=Number(memory[1])*factors[memory[2]];
    groups.set(cells[0],g);
  }
  const values=[...groups.values()];
  const replicas=Number(file.match(/-r(\d)-/)[1]);
  const result={file,replicas,samples:values.length,cpu_mean:values.reduce((a,v)=>a+v.cpu,0)/values.length,memory_sampled_max:Math.max(...values.map(v=>v.memory))};
  resourceRows.push(result);
  report.push(`| [${file.replace('-resources.csv','')}](../artifacts/${file}) | ${replicas} | ${values.length} | ${fmt(result.cpu_mean)} | ${fmt(result.memory_sampled_max)} |`);
}
fs.writeFileSync(path.join(artifacts,'resource-summary.json'),JSON.stringify(resourceRows,null,2)+'\n');
const means={};
for(const replicas of [1,3]){const values=rows.filter(r=>r.scenario==='baseline'&&r.replicas===replicas).map(r=>r.summary.rps);means[replicas]=values.reduce((a,v)=>a+v,0)/values.length;}
const failure=rows.find(r=>r.scenario==='failure');
const d0=rows.find(r=>r.scenario==='degradation-baseline');const d1=rows.find(r=>r.scenario==='degradation');
report.push('','## Interpretación y conclusiones','','1. **Consistencia:** la prueba de 100 matrículas para 10 cupos confirmó 10 y rechazó 90, con verificación SQL de filas y contador. Las pruebas de duplicados e idempotencia confirmaron una sola matrícula por operación. Esta conclusión se limita a los escenarios ejecutados y al esquema sin modificaciones administrativas.',
`2. **Escala:** la media de RPS de las dos ejecuciones fue ${fmt(means[1])} con una réplica y ${fmt(means[3])} con tres, una diferencia aproximada de ${fmt((means[3]/means[1]-1)*100)} %. Es pequeña en esta carga con pausa y no demuestra una mejora general ni una diferencia estadísticamente significativa. Añadir procesos aumenta recursos y conexiones; PostgreSQL sigue compartido.`,
`3. **Caída y recuperación:** durante toda la ventana k6 hubo ${fmt(failure.summary.error_rate*100)} % de errores. Tras la espera de convergencia se observaron 20 respuestas correctas desde la réplica superviviente y, después de la recuperación, 20 respuestas que incluyeron nuevamente backend-2. Las observaciones con fecha están en los JSON failure-*-down y failure-*-recovery. No se ocultan los errores del intervalo de detección.`,
`4. **Degradación:** al añadir 250 ms en la lectura controlada, la media pasó de ${fmt(d0.summary.mean_ms)} a ${fmt(d1.summary.mean_ms)} ms y los RPS de ${fmt(d0.summary.rps)} a ${fmt(d1.summary.rps)}. Se registró ${fmt(d1.summary.error_rate*100)} % de errores en esa ejecución. El aumento de latencia y menor tráfico son coherentes con el mismo número de clientes esperando más por respuesta.`,
'5. **Límites:** las pruebas se realizaron en un solo Windows con Docker Desktop/WSL2, con otras aplicaciones y sin aislamiento de CPU. Dos repeticiones no constituyen una evaluación de producción. Un fallo con pocos valores extremos puede tener media superior al p95; ambos son estadísticas válidas de esa distribución. La caída de todo el host, del proxy o de PostgreSQL sigue fuera de la protección demostrada.',
'','## Evidencia y reproducción','','Los JSON originales contienen también las métricas completas de k6. `artifacts/results.csv` y `artifacts/results.json` exportan el histórico guardado en PostgreSQL. `resource-summary.json` resume los CSV de muestras sin sustituirlos. Consulta `PRUEBAS.md` para los comandos y `DEMO.md` para la exposición. Ejecuta `node tests/generate-report.cjs` tras exportar nuevos experimentos para regenerar este documento; usa Node.js ya instalado o un contenedor.','');
fs.writeFileSync(path.join(root,'docs/RESULTADOS.md'),report.join('\n'));
console.log(JSON.stringify({runs:rows.length,meanRps:means,failureErrors:failure.summary.error_rate,resourceFiles:resourceRows.length}));
