// Loaded first by standalone scripts (seed, tests) so process.env is populated before db imports.
for (const file of ['.env.development.local', '.env.local', '.env']) {
  try {
    process.loadEnvFile(file)
  } catch {
    /* file not present — keep going */
  }
}
