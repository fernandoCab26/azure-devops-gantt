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
  attributes?: {
    startDate?: string
    finishDate?: string
  }
}

export interface GanttTaskNode {
  id: string
  title: string
  parentTitle: string
  parentId: string
  workItemType: string
  assignedTo?: string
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
  workItemType: string
  assignedTo?: string
  tasks: GanttTaskNode[]
}

export interface GanttRow {
  id: string
  title: string
  level: number
  kind: 'parent' | 'task'
  workItemId: string
  itemType: string
  assignedTo?: string
  parentWorkItemId?: string
  workItemUrl?: string
  plannedStart?: Date
  plannedEnd?: Date
  realStart?: Date
  realEnd?: Date
  plannedHours?: number
  realHours?: number
  state?: string
}
