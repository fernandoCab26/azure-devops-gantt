import type { AzureIteration, AzureProject, AzureTeam, GanttParentNode, GanttTaskNode } from '../types'

interface AzureListResponse<T> {
  value: T[]
}

interface WorkItemRelation {
  rel?: string
  source?: { id: number }
  target?: { id: number }
}

interface WorkItemRef {
  id: number
  fields: Record<string, unknown>
  relations?: Array<{ rel?: string; url?: string }>
}

interface BatchResponse {
  value: WorkItemRef[]
}

const PARENT_TYPES = new Set(['user story', 'bug', 'feature'])

export class AzureDevOpsClient {
  private readonly organization: string
  private readonly authHeader: string

  constructor(organization: string, pat: string) {
    this.organization = organization.trim()
    this.authHeader = `Basic ${btoa(`:${pat}`)}`
  }

  private get baseUrl(): string {
    return `https://dev.azure.com/${encodeURIComponent(this.organization)}`
  }

  private async request<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: this.authHeader,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
    if (!response.ok) {
      const body = await response.text()
      throw new Error(`Azure DevOps API ${response.status}: ${body || response.statusText}`)
    }
    return (await response.json()) as T
  }

  async getProjects(): Promise<AzureProject[]> {
    const data = await this.request<AzureListResponse<AzureProject>>(
      `${this.baseUrl}/_apis/projects?api-version=7.1-preview.4`,
    )
    return data.value
  }

  async getTeams(project: string): Promise<AzureTeam[]> {
    const encodedProject = encodeURIComponent(project)
    const data = await this.request<AzureListResponse<AzureTeam>>(
      `${this.baseUrl}/_apis/projects/${encodedProject}/teams?api-version=7.1-preview.3`,
    )
    return data.value
  }

  async getIterations(project: string, team: string): Promise<AzureIteration[]> {
    const encodedProject = encodeURIComponent(project)
    const encodedTeam = encodeURIComponent(team)
    const data = await this.request<AzureListResponse<AzureIteration>>(
      `${this.baseUrl}/${encodedProject}/${encodedTeam}/_apis/work/teamsettings/iterations?api-version=7.1-preview.1`,
    )
    return data.value
  }

  async getSprintHierarchy(project: string, team: string, iterationId: string): Promise<GanttParentNode[]> {
    const encodedProject = encodeURIComponent(project)
    const encodedTeam = encodeURIComponent(team)
    const encodedIteration = encodeURIComponent(iterationId)
    const relationData = await this.request<AzureListResponse<WorkItemRelation>>(
      `${this.baseUrl}/${encodedProject}/${encodedTeam}/_apis/work/teamsettings/iterations/${encodedIteration}/workitems?api-version=7.1-preview.1`,
      { method: 'POST' },
    )

    const relationIds = relationData.value
      .flatMap((relation) => [relation.source?.id, relation.target?.id])
      .filter((value): value is number => typeof value === 'number')
    const uniqueIds = Array.from(new Set(relationIds))

    if (uniqueIds.length === 0) {
      return []
    }

    const fields = [
      'System.Id',
      'System.Title',
      'System.WorkItemType',
      'System.State',
      'System.CreatedDate',
      'Microsoft.VSTS.Common.ActivatedDate',
      'Microsoft.VSTS.Scheduling.OriginalEstimate',
      'Microsoft.VSTS.Scheduling.CompletedWork',
      'Microsoft.VSTS.Common.ClosedDate',
    ]

    const cache = new Map<number, WorkItemRef>()
    await this.loadWorkItems(uniqueIds, fields, cache)
    await this.loadMissingParents(fields, cache)

    const taskItems = Array.from(cache.values()).filter(
      (item) => String(item.fields['System.WorkItemType'] ?? '').toLowerCase() === 'task',
    )

    const grouped = new Map<string, GanttParentNode>()
    const unresolved = new Set<number>()

    taskItems.forEach((taskItem) => {
      const taskTypeParent = this.resolveParentItem(taskItem, cache)
      if (!taskTypeParent) {
        unresolved.add(taskItem.id)
        return
      }
      const parentNode = grouped.get(String(taskTypeParent.id)) ?? {
        id: String(taskTypeParent.id),
        title: String(taskTypeParent.fields['System.Title'] ?? `Work Item ${taskTypeParent.id}`),
        tasks: [],
      }
      parentNode.tasks.push(this.toTaskNode(taskItem, parentNode.title))
      grouped.set(parentNode.id, parentNode)
    })

    if (unresolved.size > 0) {
      const unresolvedTasks: GanttTaskNode[] = []
      unresolved.forEach((itemId) => {
        const task = cache.get(itemId)
        if (task) {
          unresolvedTasks.push(this.toTaskNode(task, 'Sin padre válido (User Story/Bug/Feature)'))
        }
      })
      grouped.set('sin-padre', {
        id: 'sin-padre',
        title: 'Sin padre válido (User Story/Bug/Feature)',
        tasks: unresolvedTasks,
      })
    }

    return Array.from(grouped.values()).sort((left, right) => left.title.localeCompare(right.title))
  }

  private async loadWorkItems(ids: number[], fields: string[], cache: Map<number, WorkItemRef>): Promise<void> {
    const chunkSize = 200
    for (let start = 0; start < ids.length; start += chunkSize) {
      const chunk = ids.slice(start, start + chunkSize)
      const data = await this.request<BatchResponse>(`${this.baseUrl}/_apis/wit/workitemsbatch?api-version=7.1-preview.1`, {
        method: 'POST',
        body: JSON.stringify({
          ids: chunk,
          fields,
          '$expand': 'relations',
        }),
      })
      data.value.forEach((item) => {
        cache.set(item.id, item)
      })
    }
  }

  private async loadMissingParents(fields: string[], cache: Map<number, WorkItemRef>): Promise<void> {
    while (true) {
      const missing = new Set<number>()
      cache.forEach((item) => {
        const parentId = this.getDirectParentId(item)
        if (parentId && !cache.has(parentId)) {
          missing.add(parentId)
        }
      })
      if (missing.size === 0) {
        return
      }
      await this.loadWorkItems(Array.from(missing), fields, cache)
    }
  }

  private resolveParentItem(task: WorkItemRef, cache: Map<number, WorkItemRef>): WorkItemRef | null {
    const visited = new Set<number>()
    let pointer = this.getDirectParentId(task)

    while (pointer && !visited.has(pointer)) {
      visited.add(pointer)
      const parent = cache.get(pointer)
      if (!parent) {
        return null
      }
      const type = String(parent.fields['System.WorkItemType'] ?? '').toLowerCase()
      if (PARENT_TYPES.has(type)) {
        return parent
      }
      pointer = this.getDirectParentId(parent)
    }
    return null
  }

  private getDirectParentId(item: WorkItemRef): number | null {
    const relation = item.relations?.find((value) => value.rel === 'System.LinkTypes.Hierarchy-Reverse')
    if (!relation?.url) {
      return null
    }
    const parts = relation.url.split('/')
    const idText = parts[parts.length - 1]
    const parsed = Number.parseInt(idText, 10)
    return Number.isNaN(parsed) ? null : parsed
  }

  private toTaskNode(item: WorkItemRef, parentTitle: string): GanttTaskNode {
    const taskId = String(item.id)
    const title = String(item.fields['System.Title'] ?? `Task ${taskId}`)
    const activated = this.parseDate(item.fields['Microsoft.VSTS.Common.ActivatedDate'])
    const created = this.parseDate(item.fields['System.CreatedDate'])
    const closed = this.parseDate(item.fields['Microsoft.VSTS.Common.ClosedDate'])
    const start = activated ?? created

    if (!start) {
      throw new Error(`La tarea ${taskId} no tiene Activated Date ni Created Date.`)
    }

    const originalEstimate = this.parseNumber(item.fields['Microsoft.VSTS.Scheduling.OriginalEstimate'])
    const completedWork = this.parseNumber(item.fields['Microsoft.VSTS.Scheduling.CompletedWork'])
    const plannedEnd =
      originalEstimate && originalEstimate > 0
        ? new Date(start.getTime() + originalEstimate * 60 * 60 * 1000)
        : undefined

    return {
      id: taskId,
      title,
      parentTitle,
      start,
      plannedEnd,
      realEnd: closed ?? undefined,
      originalEstimate: originalEstimate ?? undefined,
      completedWork: completedWork ?? undefined,
      state: String(item.fields['System.State'] ?? ''),
    }
  }

  private parseDate(raw: unknown): Date | null {
    if (typeof raw !== 'string') {
      return null
    }
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? null : date
  }

  private parseNumber(raw: unknown): number | null {
    if (typeof raw === 'number') {
      return raw
    }
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number(raw)
      return Number.isNaN(parsed) ? null : parsed
    }
    return null
  }
}
