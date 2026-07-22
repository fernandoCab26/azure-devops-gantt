# Azure DevOps Sprint Gantt

Aplicación web para visualizar tareas de un sprint de Azure DevOps en formato Gantt, comparando:

- **Planeado:** Inicio (Activated Date o Created Date) + Original Estimate
- **Real:** Inicio (Activated/Created) a Closed Date

## Requisitos

- Node.js 20+
- PAT de Azure DevOps con permisos para leer Work Items y metadata de proyecto/team

## Ejecución local

```bash
npm install
npm run dev
```

## Flujo de uso

1. Abre **/configuracion** para capturar **Organización** y **PAT**.
2. Conecta para cargar proyectos.
3. Abre **/diagram** para seleccionar **Proyecto**, **Team** y **Sprint**.
4. El Gantt se carga al seleccionar sprint y también puede recargarse con el botón.

## Alcance funcional actual

- App web independiente (fuera de Azure DevOps)
- Template Agile (padres User Story/Bug/Feature con tareas hijas)
- Persistencia de configuración y PAT en `localStorage` con cifrado básico AES-GCM
- Rutas separadas:
  - `/diagram` (default)
  - `/configuracion` (token/PAT)
- UI con componentes estilo shadcn
- IDs de work item clicables a Azure DevOps (nueva pestaña)
- Horas decimales planeadas y reales en columnas y tooltips del diagrama
- Tareas hijas con etiqueta `id - nombre`
- Tiempo real de tareas hijas calculado desde `Completed Work`
