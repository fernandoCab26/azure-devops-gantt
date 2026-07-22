import { KeyRound, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

interface ConnectionModuleProps {
  organization: string
  pat: string
  loading: boolean
  connected: boolean
  onOrganizationChange: (value: string) => void
  onPatChange: (value: string) => void
  onConnect: () => void
}

export function ConnectionModule({
  organization,
  pat,
  loading,
  connected,
  onOrganizationChange,
  onPatChange,
  onConnect,
}: ConnectionModuleProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Configuración PAT</CardTitle>
        <CardDescription>Módulo independiente de autenticación y conexión</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
          <label className="space-y-2 text-sm">
            <span className="text-muted-foreground">Organización</span>
            <Input
              value={organization}
              onChange={(event) => onOrganizationChange(event.target.value)}
              placeholder="mi-organizacion"
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="text-muted-foreground">PAT</span>
            <Input
              type="password"
              value={pat}
              onChange={(event) => onPatChange(event.target.value)}
              placeholder="xxxxxxxxxxxxxxxx"
            />
          </label>
          <Button type="button" className="self-end" onClick={onConnect} disabled={loading}>
            <Link2 />
            {loading ? 'Conectando...' : connected ? 'Reconectar' : 'Conectar'}
          </Button>
        </div>
        <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <KeyRound className="h-3.5 w-3.5" />
          El PAT se guarda en localStorage con cifrado básico.
        </p>
      </CardContent>
    </Card>
  )
}
