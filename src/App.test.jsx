import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import App from './App.jsx'
import { overallStatus } from './status.js'

describe('overallStatus', () => {
  it('is operational when every service is up', () => {
    expect(overallStatus([{ status: 'up' }])).toBe('All systems operational')
  })

  it('is degraded when one service is degraded', () => {
    expect(overallStatus([{ status: 'up' }, { status: 'degraded' }])).toBe('Partially degraded')
  })

  it('reports an outage when any service is down', () => {
    expect(overallStatus([{ status: 'degraded' }, { status: 'down' }])).toBe('Major outage')
  })
})

describe('App', () => {
  it('shows the page title', () => {
    expect(renderToStaticMarkup(<App />)).toContain('Platform Status Board')
  })
})
