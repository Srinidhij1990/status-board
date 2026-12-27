// Worst status wins: any "down" beats "degraded", which beats "up".
export function overallStatus(services) {
  if (services.some((s) => s.status === 'down')) return 'Major outage'
  if (services.some((s) => s.status === 'degraded')) return 'Partially degraded'
  return 'All systems operational'
}
