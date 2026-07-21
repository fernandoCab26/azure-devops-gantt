export interface AzureProject {
  id: string
  name: string
}

export interface AzureTeam {
  id: string
  name: string
}

export interface AzureIteration {
  id: string
  name: string
  path: string
  startDate?: string
  finishDate?: string
}

export interface GanttTaskNode {
  id: string
  title: string
  parentTitle: string
  start: Date
  plannedEnd?: Date
  realEnd?: Date
  originalEstimate?: number
  completedWork?: number
  state?: string
}

export interface GanttParentNode {
  id: string
  title: string
  tasks: GanttTaskNode[]
}

export interface GanttRow {
  id: string
  title: string
  level: number
  kind: 'parent' | 'task'
  parentId?: string
  plannedStart?: Date
  plannedEnd?: Date
  realStart?: Date
  realEnd?: Date
  state?: string
}
