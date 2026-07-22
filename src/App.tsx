import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ChartGantt, Menu, PanelLeftClose, Settings } from 'lucide-react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { ConnectionModule } from '@/components/modules/ConnectionModule'
import { VisualizationModule } from '@/components/modules/VisualizationModule'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from '@/components/ui/sidebar'
import { AzureDevOpsClient } from '@/services/azureDevOpsApi'
import { decryptPat, encryptPat, loadStoredConfig, saveStoredConfig } from '@/services/storage'
import type { AzureIteration, AzureProject, AzureTeam, GanttRow } from '@/types'
import { buildGanttRows } from '@/utils/gantt'

function parseIterationDate(raw?: string): Date | undefined {
  if (!raw) {
    return undefined
  }
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) {
    return undefined
  }
  // Normalize to local calendar day to avoid UTC offset shifting one day backward/forward.
  return new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 12, 0, 0, 0)
}

function App() {
  const [organization, setOrganization] = useState('')
  const [pat, setPat] = useState('')
  const [projectName, setProjectName] = useState('')
  const [teamName, setTeamName] = useState('')
  const [iterationId, setIterationId] = useState('')

  const [projects, setProjects] = useState<AzureProject[]>([])
  const [teams, setTeams] = useState<AzureTeam[]>([])
  const [iterations, setIterations] = useState<AzureIteration[]>([])
  const [rows, setRows] = useState<GanttRow[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [connected, setConnected] = useState(false)
  const [bootstrapping, setBootstrapping] = useState(true)
  const [sidebarVisible, setSidebarVisible] = useState(true)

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
        if (active) {
          setBootstrapping(false)
        }
        return
      }
      setOrganization(stored.organization)
      setProjectName(stored.projectName)
      setTeamName(stored.teamName)
      setIterationId(stored.sprintId)
      if (!stored.encryptedPat) {
        if (active) {
          setBootstrapping(false)
        }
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
      } finally {
        if (active) {
          setBootstrapping(false)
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

  const connectAndLoadProjects = useCallback(async () => {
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
  }, [client, persistConfig])

  useEffect(() => {
    if (bootstrapping || connected || !client) {
      return
    }
    void connectAndLoadProjects()
  }, [bootstrapping, client, connectAndLoadProjects, connected])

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
  }, [connected, persistConfig])

  const buildWorkItemUrl = useCallback((itemId: string): string => {
    const encodedOrganization = encodeURIComponent(organization.trim())
    const encodedProject = encodeURIComponent(projectName.trim())
    return `https://dev.azure.com/${encodedOrganization}/${encodedProject}/_workitems/edit/${encodeURIComponent(itemId)}`
  }, [organization, projectName])

  const loadGantt = useCallback(async () => {
    if (!client || !projectName || !teamName || !iterationId) {
      setError('Debes seleccionar proyecto, equipo y sprint.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const parentNodes = await client.getSprintHierarchy(projectName, teamName, iterationId)
      const mappedRows = buildGanttRows(parentNodes).map((row) => ({
        ...row,
        workItemUrl: buildWorkItemUrl(row.workItemId),
      }))
      setRows(mappedRows)
      await persistConfig()
    } catch (loadError) {
      setRows([])
      setError(getErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [buildWorkItemUrl, client, iterationId, persistConfig, projectName, teamName])

  useEffect(() => {
    if (!connected || !iterationId || !projectName || !teamName) {
      return
    }
    void loadGantt()
  }, [connected, iterationId, loadGantt, projectName, teamName])

  const hasToken = pat.trim().length > 0
  const selectedIteration = iterations.find((iteration) => iteration.id === iterationId)
  const sprintStartRaw = selectedIteration?.startDate ?? selectedIteration?.attributes?.startDate
  const sprintEndRaw = selectedIteration?.finishDate ?? selectedIteration?.attributes?.finishDate
  const sprintStart = parseIterationDate(sprintStartRaw)
  const sprintEnd = parseIterationDate(sprintEndRaw)

  return (
    <div className="min-h-screen w-full min-w-0">
      <Sidebar visible={sidebarVisible}>
        <SidebarHeader>Azure DevOps Gantt</SidebarHeader>
        <SidebarContent>
          <NavLink
            to="/diagram"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`
            }
          >
            <ChartGantt className="h-4 w-4" />
            Diagrama
          </NavLink>
          <SidebarFooter>
            <NavLink
              to="/configuracion"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-md px-3 py-2 text-sm ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`
              }
            >
              <Settings className="h-4 w-4" />
              Configuración
            </NavLink>
          </SidebarFooter>
        </SidebarContent>
      </Sidebar>
      <div className={`min-w-0 transition-all ${sidebarVisible ? 'pl-[220px]' : 'pl-0'}`}>
        <div className="sticky top-0 z-30 border-b bg-background/95 px-3 py-2 backdrop-blur">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setSidebarVisible((value) => !value)}
            title={sidebarVisible ? 'Ocultar menú' : 'Mostrar menú'}
          >
            {sidebarVisible ? <PanelLeftClose className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </Button>
        </div>
        <Routes>
          <Route path="/" element={<Navigate to="/diagram" replace />} />
          <Route
            path="/configuracion"
            element={
              <ConfigPage
                organization={organization}
                pat={pat}
                loading={loading}
                connected={connected}
                onOrganizationChange={(value) => {
                  setOrganization(value)
                  setConnected(false)
                }}
                onPatChange={(value) => {
                  setPat(value)
                  setConnected(false)
                }}
                onConnect={() => {
                  void connectAndLoadProjects()
                }}
                error={error}
              />
            }
          />
          <Route
            path="/diagram"
            element={
              <DiagramPage
                bootstrapping={bootstrapping}
                hasToken={hasToken}
                loading={loading}
                error={error}
                projects={projects}
                teams={teams}
                iterations={iterations}
                projectName={projectName}
                teamName={teamName}
                iterationId={iterationId}
                rows={rows}
                sprintStart={sprintStart}
                sprintEnd={sprintEnd}
                onProjectChange={(value) => {
                  setProjectName(value)
                  setTeamName('')
                  setIterationId('')
                  setRows([])
                }}
                onTeamChange={(value) => {
                  setTeamName(value)
                  setIterationId('')
                  setRows([])
                }}
                onIterationChange={(value) => setIterationId(value)}
                onVisualize={() => {
                  void loadGantt()
                }}
              />
            }
          />
          <Route path="*" element={<Navigate to="/diagram" replace />} />
        </Routes>
      </div>
    </div>
  )
}

interface ConfigPageProps {
  organization: string
  pat: string
  loading: boolean
  connected: boolean
  error: string
  onOrganizationChange: (value: string) => void
  onPatChange: (value: string) => void
  onConnect: () => void
}

function ConfigPage({
  organization,
  pat,
  loading,
  connected,
  error,
  onOrganizationChange,
  onPatChange,
  onConnect,
}: ConfigPageProps) {
  return (
    <main className="flex min-h-screen w-full min-w-0 flex-col gap-4 p-4">
      <header>
        <h1 className="text-2xl font-semibold">Configuración</h1>
        <p className="text-sm text-muted-foreground">Administra credenciales PAT</p>
      </header>
      <ConnectionModule
        organization={organization}
        pat={pat}
        loading={loading}
        connected={connected}
        onOrganizationChange={onOrganizationChange}
        onPatChange={onPatChange}
        onConnect={onConnect}
      />
      {error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </main>
  )
}

interface DiagramPageProps {
  bootstrapping: boolean
  hasToken: boolean
  loading: boolean
  error: string
  projects: AzureProject[]
  teams: AzureTeam[]
  iterations: AzureIteration[]
  projectName: string
  teamName: string
  iterationId: string
  rows: GanttRow[]
  sprintStart?: Date
  sprintEnd?: Date
  onProjectChange: (value: string) => void
  onTeamChange: (value: string) => void
  onIterationChange: (value: string) => void
  onVisualize: () => void
}

function DiagramPage({
  bootstrapping,
  hasToken,
  loading,
  error,
  projects,
  teams,
  iterations,
  projectName,
  teamName,
  iterationId,
  rows,
  sprintStart,
  sprintEnd,
  onProjectChange,
  onTeamChange,
  onIterationChange,
  onVisualize,
}: DiagramPageProps) {
  const navigate = useNavigate()

  return (
    <main className="flex min-h-screen w-full min-w-0 flex-col gap-4 p-4">
      <header>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">Azure DevOps Sprint Gantt</h1>
          <p className="text-sm text-muted-foreground">Planeado vs real con navegación directa a Work Items</p>
        </div>
      </header>

      <Separator />

      {bootstrapping ? (
        <Alert>
          <AlertTitle>Cargando configuración...</AlertTitle>
          <AlertDescription>Espera un momento mientras se descifra el PAT guardado.</AlertDescription>
        </Alert>
      ) : null}

      {!bootstrapping && !hasToken ? (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Token no configurado</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Para visualizar el diagrama primero debes configurar tu PAT.</p>
            <Button onClick={() => navigate('/configuracion')}>
              <Settings className="h-4 w-4" />
              Ir a configuración
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <VisualizationModule
          projects={projects}
          teams={teams}
          iterations={iterations}
          projectName={projectName}
          teamName={teamName}
          iterationId={iterationId}
          loading={loading}
          rows={rows}
          sprintStart={sprintStart}
          sprintEnd={sprintEnd}
          onProjectChange={onProjectChange}
          onTeamChange={onTeamChange}
          onIterationChange={onIterationChange}
          onVisualize={onVisualize}
        />
      )}

      {error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </main>
  )
}

export default App
