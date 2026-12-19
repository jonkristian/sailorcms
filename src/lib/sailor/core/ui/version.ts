/** The running Sailor's version, e.g. `2.7.0`; empty when built without the `sailor()` plugin. */
export const sailorVersion: string =
  typeof __SAILOR_VERSION__ === 'string' ? __SAILOR_VERSION__ : '';

export const changelogUrl = 'https://github.com/sailorcms/cms/blob/master/CHANGELOG.md';
