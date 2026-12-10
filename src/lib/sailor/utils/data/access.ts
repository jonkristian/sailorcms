// Template access rules for public reads. Consumers `instanceof`-check
// AccessDeniedError to render a 403.

export { AccessDeniedError, assertAccess } from 'sailorcms/core/data/read/access';
