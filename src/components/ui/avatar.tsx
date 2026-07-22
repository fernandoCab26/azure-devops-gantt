import { cn } from '@/lib/utils'

interface AvatarProps {
  name?: string
  className?: string
}

function initialsFromName(name?: string): string {
  if (!name || name.trim() === '') {
    return '?'
  }
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((item) => item.length > 0)
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function Avatar({ name, className }: AvatarProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700',
        className,
      )}
      title={name ?? 'Sin asignar'}
    >
      {initialsFromName(name)}
    </span>
  )
}

export { Avatar }
