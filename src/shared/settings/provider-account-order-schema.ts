import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

// No retained agent has an ordered managed-account roster, so the persisted shape accepts nothing.
export const ProviderAccountOrderSchema = lazyZodSchema(() => z.object({}))

export const ProviderAccountOrderUpdateSchema = lazyZodSchema(() =>
  ProviderAccountOrderSchema.strict()
)
