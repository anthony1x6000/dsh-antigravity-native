/**
 * DSH compaction on an Antigravity session = agy's own `/compact` in the same
 * conversation.
 *
 * agy does not hand out its condensed history, so DSH's checkpoint is a short
 * recap cut from the messages being condensed. It carries a marker naming the
 * conversation that already holds the span; that conversation is never sent the
 * checkpoint. The recap is only read when another provider takes over or when
 * the conversation is lost.
 *
 * @module dsh-antigravity-native/native-compact
 */

const RECAP_LIMIT = 12_000
const MESSAGE_LIMIT = 2_000
const MARKER = /\[condensed in Antigravity conversation ([^\]\s]+)\]/

/** DSH's source kind for the message that replaces a condensed span. */
export const CHECKPOINT_KIND = 'compact-checkpoint'

function textOf(message) {
  const parts = []
  for (const block of message?.content ?? []) {
    if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n').trim()
}

/** The conversation that already holds the span a checkpoint replaced, if any. */
export function heldBy(message) {
  if (message?.role !== 'user' || message.source?.kind !== CHECKPOINT_KIND) return undefined
  return MARKER.exec(textOf(message))?.[1]
}

/**
 * Build DSH's checkpoint text without a model call: the newest messages of the
 * condensed span, oldest dropped first.
 *
 * @param {readonly any[]} messages - the span being condensed, oldest first.
 * @param {string} conversationId - the agy conversation that holds the span.
 * @returns {string}
 */
export function recap(messages, conversationId) {
  const parts = []
  let size = 0
  for (const message of [...messages].reverse()) {
    if (message.role !== 'user' && message.role !== 'assistant') continue
    const text = textOf(message).replace(new RegExp(MARKER, 'g'), '').trim()
    if (text.length === 0) continue
    const part = `[${message.role}]\n${text.length > MESSAGE_LIMIT ? `${text.slice(0, MESSAGE_LIMIT)}… [truncated]` : text}`
    if (size + part.length > RECAP_LIMIT) break
    size += part.length
    parts.unshift(part)
  }
  return [
    `[condensed in Antigravity conversation ${conversationId}]`,
    'Antigravity condensed this conversation itself and continues in the same conversation. The newest messages of the condensed part follow.',
    ...parts,
  ].join('\n\n')
}
