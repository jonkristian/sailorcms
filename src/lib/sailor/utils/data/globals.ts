// Public global reads. The reader lives in core/data/read; this is the stable
// import path for consumer sites.

export {
  getGlobals,
  getGlobalsFor,
  getAvailableGlobalTypes,
  globalTypeExists,
  createGlobalItem,
  type GlobalWithData,
  type GlobalsOptions,
  type GlobalsSingleResult,
  type GlobalsMultipleResult,
  type GlobalEntry,
  type RepeatableGlobalSlug,
  type GlobalList,
  type CreateGlobalItemOptions,
  type CreateGlobalItemResult
} from 'sailorcms/core/data/read/globals';
