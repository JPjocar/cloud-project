import { readFile } from 'node:fs/promises';

export async function runtimeConfig() {
  const config = JSON.parse(await readFile(process.env.RUNTIME_CONFIG || '/app/runtime/config.json', 'utf8'));
  if (![1, 2, 3].includes(config.replicas)) throw new Error('Invalid runtime replicas');
  return config;
}

export async function systemSnapshot(instanceId) {
  const config = await runtimeConfig();
  const instances = await Promise.all(Array.from({ length: config.replicas }, async (_, i) => {
    const id = `backend-${i + 1}`;
    const started = performance.now();
    try {
      const response = await fetch(`http://${id}:3000/ready`, { signal: AbortSignal.timeout(1500) });
      return { id, ready: response.ok, responseMs: Math.round(performance.now() - started) };
    } catch { return { id, ready: false, responseMs: null }; }
  }));
  return { instanceId, configuredReplicas: config.replicas, availableReplicas: instances.filter(i => i.ready).length, instances, checkedAt: new Date().toISOString(), monitoring: config.monitoring };
}
