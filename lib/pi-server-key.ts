// Server Pi API key lookup. Anas Shopping's Vercel setup uses PI_API_KEY;
// the owner's other project (skillsparkhub) names the same kind of key
// PI_NETWORK_SERVER_API_KEY. Accept PI_API_KEY first, fall back to
// PI_NETWORK_SERVER_API_KEY, so naming can be made consistent across his
// projects later without breaking the current Vercel setup. Nobody needs to
// rename anything now.
export function piServerApiKey(env: Record<string, string | undefined> = process.env): string {
  return env.PI_API_KEY || env.PI_NETWORK_SERVER_API_KEY || ''
}
