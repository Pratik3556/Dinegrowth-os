export function brevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY)
}
