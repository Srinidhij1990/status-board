import { services } from './services.js'
import { overallStatus } from './status.js'

// Vite bakes these values in at BUILD time (see the Dockerfile ARGs)
const environment = import.meta.env.VITE_APP_ENV || 'development'
const version = (import.meta.env.VITE_APP_VERSION || 'local').slice(0, 7)

export default function App() {
  return (
    <main>
      <header>
        <h1>Platform Status Board</h1>
        <p className={`badge ${environment}`}>
          {environment} · version {version}
        </p>
      </header>

      <h2>{overallStatus(services)}</h2>

      <ul>
        {services.map((s) => (
          <li key={s.name}>
            <span className={`dot ${s.status}`} />
            <strong>{s.name}</strong>
            <span>{s.owner}</span>
            <span>{s.status}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}
