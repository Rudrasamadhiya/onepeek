// Stands in for Metro's transform worker, so src/transformer.js can be loaded in tests.
module.exports = { transform: async () => ({ output: [] }), getCacheKey: () => 'fake' };
