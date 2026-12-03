import { expect, test } from '../utils/integration-base'

test('the NGO root alias redirects directly and keeps the original query', async ({ request }) => {
  for (const query of ['', '?lang=ro&ref=a%2Bb&ref=two%2f2026&campaign=grant+guide']) {
    const response = await request.get(`/ong${query}`, { maxRedirects: 0 })
    expect(response.status()).toBe(301)
    expect(response.headers().location).toBe(`/ngos${query}`)
  }
})
