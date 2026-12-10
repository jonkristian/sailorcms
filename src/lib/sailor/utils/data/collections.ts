// Public collection reads. The reader lives in core/data/read; this is the
// stable import path for consumer sites.

export {
  getCollections,
  getCollectionsFor,
  getAllDescendantItems,
  getAvailableCollectionTypes,
  collectionTypeExists,
  getContentSettings,
  getContentLocales,
  getDefaultLocale,
  getUrlLangs,
  urlToContentLocale,
  contentToUrlLang,
  buildLocaleHref,
  buildLocaleHomeHref,
  buildLocalePath,
  defaultLangParamMatcher,
  extractTranslations,
  dependsOnContentLocale,
  CONTENT_LOCALE_DEP,
  type CollectionItem,
  type CollectionsOptions,
  type CollectionsSingleResult,
  type CollectionsMultipleResult,
  type CollectionEntry,
  type CollectionList,
  type BuildLocaleHrefOptions
} from 'sailorcms/core/data/read/collections';
