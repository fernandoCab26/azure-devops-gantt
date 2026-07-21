import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import { GanttChart } from './components/GanttChart'
import { AzureDevOpsClient } from './services/azureDevOpsApi'
import { decryptPat, encryptPat, loadStoredConfig, saveStoredConfig } from './services/storage'
import type { AzureIteration, AzureProject, AzureTeam } from './types'
import { buildGanttRows } from './utils/gantt'

function App() {
  const [organization, setOrganization] = useState('')
  const [pat, setPat] = useState('')
  const [projectName, setProjectName] = useState('')
  const [teamName, setTeamName] = useState('')
  const [iterationId, setIterationId] = useState('')

  const [projects, setProjects] = useState<AzureProject[]>([])
  const [teams, setTeams] = useState<AzureTeam[]>([])
  const [iterations, setIterations] = useState<AzureIteration[]>([])
  const [rows, setRows] = useState<ReturnType<typeof buildGanttRows>>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [connected, setConnected] = useState(false)

  const client = useMemo(() => {
    if (!organization.trim() || !pat.trim()) {
      return null
    }
    return new AzureDevOpsClient(organization.trim(), pat.trim())
  }, [organization, pat])

  const getErrorMessage = (unknownError: unknown): string => {
    if (unknownError instanceof Error) {
      return unknownError.message
    }
    return 'Ocurrió un error inesperado.'
  }

  useEffect(() => {
    let active = true
    const load = async () => {
      const stored = loadStoredConfig()
      if (!stored) {
        return
      }
      setOrganization(stored.organization)
      setProjectName(stored.projectName)
      setTeamName(stored.teamName)
      setIterationId(stored.sprintId)
      if (!stored.encryptedPat) {
        return
      }
      try {
        const decrypted = await decryptPat(stored.encryptedPat)
        if (active) {
          setPat(decrypted)
        }
      } catch (loadError) {
        if (active) {
          setError(getErrorMessage(loadError))
        }
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const persistConfig = useCallback(async (overridePat?: string) => {
    const encryptedPat = await encryptPat(overridePat ?? pat)
    saveStoredConfig({
      organization,
      projectName,
      teamName,
      sprintId: iterationId,
      encryptedPat,
    })
  }, [iterationId, organization, pat, projectName, teamName])

  const handleConnect = async () => {
    if (!client) {
      setError('Debes indicar organización y PAT.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const loadedProjects = await client.getProjects()
      setProjects(loadedProjects)
      setConnected(true)
      await persistConfig()
    } catch (connectionError) {
      setConnected(false)
      setError(getErrorMessage(connectionError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadTeams = async () => {
      if (!client || !connected || !projectName) {
        setTeams([])
        return
      }
      setLoading(true)
      setError('')
      try {
        const teamList = await client.getTeams(projectName)
        if (active) {
          setTeams(teamList)
        }
      } catch (teamError) {
        if (active) {
          setError(getErrorMessage(teamError))
          setTeams([])
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }
    void loadTeams()
    return () => {
      active = false
    }
  }, [client, connected, projectName])

  useEffect(() => {
    let active = true
    const loadIterations = async () => {
      if (!client || !connected || !projectName || !teamName) {
        setIterations([])
        return
      }
      setLoading(true)
      setError('')
      try {
        const sprintList = await client.getIterations(projectName, teamName)
        if (active) {
          setIterations(sprintList)
        }
      } catch (iterationError) {
        if (active) {
          setError(getErrorMessage(iterationError))
          setIterations([])
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }
    void loadIterations()
    return () => {
      active = false
    }
  }, [client, connected, projectName, teamName])

  useEffect(() => {
    if (!connected) {
      return
    }
    void persistConfig()
  }, [connected, projectName, teamName, iterationId])

  const handleLoadGantt = async () => {
    if (!client || !projectName || !teamName || !iterationId) {
      setError('Debes seleccionar proyecto, equipo y sprint.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const parentNodes = await client.getSprintHierarchy(projectName, teamName, iterationId)
      setRows(buildGanttRows(parentNodes))
      await persistConfig()
    } catch (loadError) {
      setRows([])
      setError(getErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="app">
      <h1>Azure DevOps Sprint Gantt</h1>
      <p className="subtitle">Visualiza tiempo planeado vs tiempo real por tarea</p>

      <section className="panel">
        <h2>Conexión</h2>
        <div className="fields">
          <label>
            Organización
            <input
              type="text"
              value={organization}
              onChange={(event) => {
                setOrganization(event.target.value)
                setConnected(false)
              }}
              placeholder="mi-organizacion"
            />
          </label>
          <label>
            Personal Access Token (PAT)
            <input
              type="password"
              value={pat}
              onChange={(event) => {
                setPat(event.target.value)
                setConnected(false)
              }}
              placeholder="xxxxxxxxxxxxxxxx"
            />
          </label>
          <button type="button" onClick={handleConnect} disabled={loading}>
            {loading ? 'Conectando...' : 'Conectar y cargar proyectos'}
          </button>
        </div>
      </section>

      <section className="panel">
        <h2>Alcance del sprint</h2>
        <div className="fields">
          <label>
            Proyecto
            <select value={projectName} onChange={(event) => setProjectName(event.target.value)}>
              <option value="">Selecciona un proyecto</option>
              {projects.map((project) => (
                <option key={project.id} value={project.name}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Team
            <select value={teamName} onChange={(event) => setTeamName(event.target.value)}>
              <option value="">Selecciona un team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.name}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Sprint
            <select value={iterationId} onChange={(event) => setIterationId(event.target.value)}>
              <option value="">Selecciona un sprint</option>
              {iterations.map((iteration) => (
                <option key={iteration.id} value={iteration.id}>
                  {iteration.name}
                </option>
              ))}
            </select>
          </label>

          <button type="button" onClick={handleLoadGantt} disabled={loading}>
            {loading ? 'Cargando...' : 'Visualizar Gantt'}
          </button>
        </div>
      </section>

      {error ? <p className="error">{error}</p> : null}
      {rows.length > 0 ? <GanttChart rows={rows} /> : null}
    </main>
  )
}

export default App
