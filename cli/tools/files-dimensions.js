// `sailor files:dimensions`: record width and height for images stored
// before sailor kept them. Runs the app's own code through Vite, so it reads
// files from whichever storage provider the app is configured with.

export async function backfillDimensions(targetDir = process.cwd()) {
  let createServer;
  try {
    ({ createServer } = await import('vite'));
  } catch {
    throw new Error("Vite isn't installed here (production install?). Run it where Vite is.");
  }
  const server = await createServer({
    root: targetDir,
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error'
  });
  try {
    const { initializeDatabase } = await server.ssrLoadModule('sailorcms/core/db/index.server');
    await initializeDatabase();
    const { backfillImageDimensions } = await server.ssrLoadModule(
      'sailorcms/core/files/backfill-dimensions.server'
    );
    return await backfillImageDimensions();
  } finally {
    await server.close();
  }
}

export function registerFilesDimensions(program) {
  program
    .command('files:dimensions')
    .description('Record width and height for images that have none stored')
    .action(async () => {
      try {
        console.log('Reading image sizes...');
        const { updated, unreadable, failed } = await backfillDimensions();
        console.log(`✅ ${updated} updated, ${unreadable} unreadable, ${failed.length} failed`);
        for (const f of failed) console.log(`   ${f.name} (${f.id}): ${f.error}`);
        process.exit(failed.length ? 1 : 0);
      } catch (err) {
        console.error('❌ files:dimensions failed:', err.message);
        process.exit(1);
      }
    });
}
