import { BarChart3, RefreshCw } from 'lucide-react'
import { GanttChart } from '@/components/GanttChart'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { AzureIteration, AzureProject, AzureTeam, GanttRow } from '@/types'

interface VisualizationModuleProps {
  projects: AzureProject[]
  teams: AzureTeam[]
  iterations: AzureIteration[]
  projectName: string
  teamName: string
  iterationId: string
  loading: boolean
  rows: GanttRow[]
  sprintStart?: Date
  sprintEnd?: Date
  onProjectChange: (value: string) => void
  onTeamChange: (value: string) => void
  onIterationChange: (value: string) => void
  onVisualize: () => void
}

export function VisualizationModule({
  projects,
  teams,
  iterations,
  projectName,
  teamName,
  iterationId,
  loading,
  rows,
  sprintStart,
  sprintEnd,
  onProjectChange,
  onTeamChange,
  onIterationChange,
  onVisualize,
}: VisualizationModuleProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Visualización Gantt</CardTitle>
        <CardDescription>El diagrama se actualiza al seleccionar sprint o al usar el botón</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_1fr_auto]">
          <div className="space-y-2 text-sm">
            <span className="text-muted-foreground">Proyecto</span>
            <select
              value={projectName}
              onChange={(event) => onProjectChange(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Selecciona proyecto</option>
              {projects.map((project) => (
                <option key={project.id} value={project.name}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2 text-sm">
            <span className="text-muted-foreground">Team</span>
            <select
              value={teamName}
              onChange={(event) => onTeamChange(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Selecciona team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.name}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2 text-sm">
            <span className="text-muted-foreground">Sprint</span>
            <select
              value={iterationId}
              onChange={(event) => onIterationChange(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Selecciona sprint</option>
              {iterations.map((iteration) => (
                <option key={iteration.id} value={iteration.id}>
                  {iteration.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="button" className="self-end" onClick={onVisualize} disabled={loading}>
            {loading ? <RefreshCw className="animate-spin" /> : <BarChart3 />}
            {loading ? 'Cargando...' : 'Ver'}
          </Button>
        </div>

        {rows.length > 0 ? <GanttChart rows={rows} sprintStart={sprintStart} sprintEnd={sprintEnd} /> : null}
      </CardContent>
    </Card>
  )
}
