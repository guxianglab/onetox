import { timingSafeEqual } from 'node:crypto'

export function isMatchingAgentHookToken(
  headerValue: string | string[] | undefined,
  expectedToken: string
): boolean {
  // A repeated header arrives as an array; the first instance is the hook's token, as every other
  // hook header reader reads.
  const sent = Array.isArray(headerValue) ? headerValue[0] : headerValue
  if (typeof sent !== 'string' || !expectedToken) {
    return false
  }
  const actual = Buffer.from(sent, 'utf8')
  const expected = Buffer.from(expectedToken, 'utf8')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
