import test from 'node:test'
import assert from 'node:assert/strict'
import { WireServer } from '../lib/mtm-server.js'
import { openAiResponseChunks } from '../lib/openai-wire.js'

// A silent agy turn (waiting on its own background task) must still put bytes on
// the wire, or the host fetch's 300s body timeout ends it with `terminated`.
test('a quiet stream is kept alive with SSE comments the decoder ignores', async (t) => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const core = {
    async *stream() {
      await gate
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  const server = new WireServer({ core, heartbeatMs: 5 })
  t.after(async () => {
    release()
    await server.close()
  })
  const origin = await server.ensure()
  const response = await fetch(`${origin}/v1/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${server.token}` },
    body: JSON.stringify({ model: 'm', stream: true, messages: [{ role: 'user', content: 'hi' }] }),
    signal: AbortSignal.timeout(5_000),
  })

  const [probe, decoded] = response.body.tee()
  const reader = probe.getReader()
  const first = await reader.read()
  assert.match(new TextDecoder().decode(first.value), /^: ping\n\n/)
  reader.cancel()

  release()
  const chunks = []
  for await (const chunk of openAiResponseChunks(new Response(decoded, { headers: response.headers }))) chunks.push(chunk)
  assert.deepEqual(chunks.map((chunk) => chunk.type), ['finish'])
})
