// Settings that come from environment variables, keyed like the settings
// table ('storage.providers.s3.bucket'). Read at runtime and never stored.
// Credentials stay out: SMTP and Google secrets show only as `*_set` flags,
// and S3 keys are read by the S3 client itself.

export function envSettingEntries(): Record<string, unknown> {
  const env = process.env;
  const entries: Record<string, unknown> = {
    'storage.provider': env.S3_BUCKET ? 's3' : 'local',
    'storage.providers.s3.bucket': env.S3_BUCKET,
    'storage.providers.s3.region': env.S3_REGION,
    'storage.providers.s3.endpoint': env.S3_ENDPOINT,
    'storage.providers.s3.publicUrl': env.S3_PUBLIC_URL,
    'storage.providers.local.uploadDir': env.UPLOAD_DIR,
    'cache.enabled': env.CACHE_ENABLED ? env.CACHE_ENABLED === 'true' : undefined,
    'cache.provider': env.CACHE_PROVIDER,
    'cache.path': env.CACHE_PATH,
    'cache.maxSize': env.CACHE_MAX_SIZE,
    'mail.smtp.host': env.SMTP_HOST,
    'mail.smtp.port': env.SMTP_PORT,
    'mail.smtp.from': env.SMTP_FROM,
    'mail.smtp.secure': env.SMTP_SECURE,
    'mail.smtp.credentials_set': env.SMTP_USER && env.SMTP_PASS ? true : undefined,
    // A Google OAuth client id is public (it is in every OAuth redirect URL)
    'mail.gmail.client_id': env.GOOGLE_CLIENT_ID,
    'mail.gmail.client_secret_set': env.GOOGLE_CLIENT_SECRET ? true : undefined
  };
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));
}
