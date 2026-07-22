import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface SidebarProps {
  children: ReactNode
  visible: boolean
}

function Sidebar({ children, visible }: SidebarProps) {
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 w-[220px] border-r bg-card transition-transform',
        visible ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      {children}
    </aside>
  )
}

function SidebarHeader({ children }: { children: ReactNode }) {
  return <div className="border-b px-4 py-4 text-base font-semibold">{children}</div>
}

function SidebarContent({ children }: { children: ReactNode }) {
  return <div className="flex h-[calc(100vh-64px)] flex-col px-3 py-3">{children}</div>
}

function SidebarFooter({ children }: { children: ReactNode }) {
  return <div className="mt-auto">{children}</div>
}

export { Sidebar, SidebarContent, SidebarFooter, SidebarHeader }
