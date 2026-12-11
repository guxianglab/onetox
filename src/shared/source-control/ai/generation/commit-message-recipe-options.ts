import { generationOptionTokens, type GenerationArgument } from './generation-argument'
import { findOptionOccurrence } from '../../../cli/command-option-occurrence'
import { compactRecipeOptions, findRecipeOption } from './commit-message-generation-options'

export function taskPolicyRecipeArgs(
  agent: string,
  args: string[],
  _options: { toolFree?: boolean; isPrefix?: boolean; binary?: string } = {}
): string[] {
  if (agent === 'jcode') {
    return compactRecipeOptions(args, ['--tool-profile', '--tools'])
  }
  return args
}

function applyRecipeOptionOverride<T extends GenerationArgument>(args: {
  generatedArgs: T[]
  recipeArgs: T[]
  aliases: readonly string[]
  valueOptions: readonly string[]
}): { generatedArgs: T[]; recipeArgs: T[] } {
  const recipeOption = findRecipeOption(args.recipeArgs, args.aliases, args.valueOptions)
  const generatedOption = findRecipeOption(
    args.generatedArgs,
    args.aliases,
    args.valueOptions,
    0,
    false
  )
  if (!recipeOption || !generatedOption) {
    return { generatedArgs: args.generatedArgs, recipeArgs: args.recipeArgs }
  }

  const overrideTokens = args.recipeArgs.slice(
    recipeOption.index,
    recipeOption.index + recipeOption.consumed
  )
  return {
    generatedArgs: [
      ...args.generatedArgs.slice(0, generatedOption.index),
      ...overrideTokens,
      ...args.generatedArgs.slice(generatedOption.index + generatedOption.consumed)
    ],
    recipeArgs: [
      ...args.recipeArgs.slice(0, recipeOption.index),
      ...args.recipeArgs.slice(recipeOption.index + recipeOption.consumed)
    ]
  }
}

/** User recipe args outrank override prefixes, which outrank generated singleton values. */
export function applySingletonOptionOverrides<T extends GenerationArgument>(args: {
  generatedArgs: T[]
  prefixArgs: T[]
  recipeArgs: T[]
  singletonOptions: readonly (readonly string[])[]
  valueOptions: readonly string[]
}): {
  generatedArgs: T[]
  prefixArgs: T[]
  recipeArgs: T[]
  nativePrefixArgs: T[]
  nativePrefixOptions: T[]
} {
  let generatedArgs = args.generatedArgs
  let prefixArgs = args.prefixArgs
  let recipeArgs = args.recipeArgs
  const claimed: (readonly string[])[] = []

  for (const aliases of args.singletonOptions) {
    recipeArgs = compactRecipeOptions(recipeArgs, aliases, args.valueOptions, true)
    prefixArgs = compactRecipeOptions(prefixArgs, aliases, args.valueOptions, true)
    const recipeOption = findRecipeOption(recipeArgs, aliases, args.valueOptions)
    const prefixOption = findRecipeOption(prefixArgs, aliases, args.valueOptions)
    const prefixHasTerminator =
      findOptionOccurrence(
        generationOptionTokens(prefixArgs),
        ['--'],
        false,
        args.valueOptions,
        0,
        false
      ) !== null
    if (recipeOption && !prefixHasTerminator) {
      prefixArgs = compactRecipeOptions(prefixArgs, aliases, args.valueOptions)
    } else if (prefixOption && !prefixHasTerminator) {
      claimed.push(aliases)
      const generatedOption = findRecipeOption(generatedArgs, aliases, args.valueOptions, 0, false)
      if (generatedOption) {
        generatedArgs = [
          ...generatedArgs.slice(0, generatedOption.index),
          ...generatedArgs.slice(generatedOption.index + generatedOption.consumed)
        ]
      }
      continue
    }
    const withRecipe = applyRecipeOptionOverride({
      generatedArgs,
      recipeArgs,
      aliases,
      valueOptions: args.valueOptions
    })
    generatedArgs = withRecipe.generatedArgs
    recipeArgs = withRecipe.recipeArgs
  }

  // Claims refer to the compacted prefix, after precedence has selected the effective inputs.
  const spans = claimed.map((aliases) => findRecipeOption(prefixArgs, aliases, args.valueOptions)!)
  const nativePrefixOptions = spans.flatMap((option) =>
    prefixArgs.slice(option.index, option.index + option.consumed)
  )
  const nativePrefixArgs = [...prefixArgs]
  for (const option of spans.sort((left, right) => right.index - left.index)) {
    nativePrefixArgs.splice(option.index, option.consumed)
  }
  return { generatedArgs, prefixArgs, recipeArgs, nativePrefixArgs, nativePrefixOptions }
}
