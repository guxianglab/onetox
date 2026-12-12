import { resolveNativeBrowserNetworkExecutionRoute } from './browser-network-execution-route'
import type { BrowserNetworkExecutionRouteResolver } from './browser-network-execution-route-contract'

export const resolveBrowserNetworkExecutionRoute: BrowserNetworkExecutionRouteResolver = async (
  context
) => resolveNativeBrowserNetworkExecutionRoute(context)
