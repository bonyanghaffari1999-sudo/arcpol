import ui from '@nuxt/ui/vue-plugin'
import './styles/admin-nuxt.css'

export function installAdminDashboard(app) {
  app.use(ui)
}

import './styles/admin-workspace.css'
