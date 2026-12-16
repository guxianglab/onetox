// Enterprise hard-slim build: OneTox Cloud's invite emails were removed (Wave 3). The share stands
// either way; every invite answers "not sent", as a host without OneTox Cloud always did.

export type BotInviteEmail = { to: string; agentName: string }

/** A call as the host's signed-in account, with its access token and the sign-in service's address. */
export type BotInviteCloudCall = <T>(
  operation: (accessToken: string, apiBaseUrl: string) => Promise<T>
) => Promise<{ status: 'ok'; value: T } | { status: 'reconnect-required' }>

/** Whether the email went out; false (Email not sent yet) on a host with no OneTox Cloud. Never
 *  throws, since a share is never refused for its email. */
export async function sendBotInviteEmail(
  _call: BotInviteCloudCall | null,
  _invite: BotInviteEmail
): Promise<boolean> {
  return false
}
