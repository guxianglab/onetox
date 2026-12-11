type PublicMethods<T> = Pick<T, keyof T>

export function bindLazyAsyncMethods<T extends object>(
  load: () => Promise<T>,
  names: readonly (keyof T)[]
): Partial<PublicMethods<T>> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fromEntries loses the key type of the names it was built from.
  return Object.fromEntries(
    names.map((name) => [
      name,
      async (...args: unknown[]) => {
        const instance = await load()
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: every name in names is checked against T, whose members are all methods.
        return (instance[name] as (...callArgs: unknown[]) => unknown)(...args)
      }
    ])
  ) as Partial<PublicMethods<T>>
}
