export function log(level, event, details = {}) {
  console[level === 'error' ? 'error' : 'log'](JSON.stringify({ timestamp: new Date().toISOString(), level, event, instanceId: process.env.INSTANCE_ID || 'migrate', ...details }));
}
