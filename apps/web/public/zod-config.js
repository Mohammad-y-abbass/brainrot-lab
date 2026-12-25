// Zod tests whether it may generate code, which the content security policy forbids and the
// browser then reports as an error. This has to be set before any module loads.
globalThis.__zod_globalConfig = { jitless: true };
