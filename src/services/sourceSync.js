export const syncSources = async (sources, fetchContent, parseContent) =>
  Promise.all(sources.map(async (source) => {
    try {
      const raw = await fetchContent(source.url);
      if (!raw) throw new Error('Source returned no data.');

      const items = await parseContent(raw, source.type, source.format);
      if (!Array.isArray(items)) throw new Error('Source parser returned invalid data.');

      return { type: source.type, status: 'success', items, count: items.length };
    } catch (error) {
      console.warn(`[${source.type}] Sync failed:`, error);
      return {
        type: source.type,
        status: 'failed',
        items: [],
        count: 0,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }));
