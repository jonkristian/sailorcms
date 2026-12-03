// `sailor search:reindex`: rebuild the search index from scratch.
//
// Runs the app's own indexer (`SearchIndexService.reindexAll`, the same one
// behind the admin's rebuild button) through Vite, so the CLI indexes exactly
// what the app does: blocks, arrays, relations and every translation.

export async function reindexAll(targetDir = process.cwd()) {
  let createServer;
  try {
    ({ createServer } = await import('vite'));
  } catch {
    throw new Error(
      "Vite isn't installed here (production install?). Rebuild from the admin instead: Settings → Search."
    );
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
    const { SearchIndexService } = await server.ssrLoadModule(
      'sailorcms/core/services/search-index.server'
    );
    return await SearchIndexService.reindexAll();
  } finally {
    await server.close();
  }
}

export function registerSearchReindex(program) {
  program
    .command('search:reindex')
    .description('Rebuild the search index from scratch, as the admin rebuild does')
    .action(async () => {
      try {
        console.log('Rebuilding search index...');
        const { indexed, skipped } = await reindexAll();
        console.log(`✅ Search index rebuilt: ${indexed} indexed, ${skipped} skipped`);
        process.exit(0);
      } catch (err) {
        console.error('❌ search:reindex failed:', err.message);
        process.exit(1);
      }
    });
}
