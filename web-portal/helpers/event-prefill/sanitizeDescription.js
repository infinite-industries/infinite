/**
 * sanitizeDescription
 *
 * Sanitizes rich-text event descriptions (HTML) with DOMPurify, using an
 * allowlist built from the Quill toolbar in `components/RichEditor.vue`, plus
 * harmless formatting found in past submissions (sup/sub, hr, tel: links).
 * `EventView.vue` renders descriptions with `v-html`, so anything that can
 * reach it without passing through the editor (e.g. a `?description=` prefill)
 * must go through here first.
 *
 * Browser-only: DOMPurify needs a DOM. On the server `isSanitizerAvailable()`
 * returns false and callers should skip the value (the form is client-only,
 * so the server never renders it).
 */
import createDOMPurify from 'dompurify'

/** Shared allowlist, currently only used here, but exporting for upcoming work. */
export const DESCRIPTION_SANITIZE_CONFIG = Object.freeze({
  ALLOWED_TAGS: [
    'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'strong', 'b', 'em', 'i', 'u', 's',
    'blockquote', 'q', 'pre', 'code',
    'ol', 'ul', 'li',
    'a', 'span',
    'sup', 'sub', 'hr',
    // Quill 2 code blocks render as <div class="ql-code-block-container">
    'div'
  ],
  // `data-list` is how Quill 2 marks bullet vs ordered <li> inside <ol>
  ALLOWED_ATTR: ['href', 'target', 'rel', 'class', 'style', 'data-list'],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  // only applies to URI attributes (href) because of ADD_URI_SAFE_ATTR below
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:)/i,
  // with a custom ALLOWED_URI_REGEXP, DOMPurify checks every attribute value
  // against it unless the attribute is "URI safe" (class and style already are)
  ADD_URI_SAFE_ATTR: ['target', 'rel', 'data-list']
})

// Quill classes: alignment (ql-align-*), indent (ql-indent-N), code blocks, etc.
const ALLOWED_CLASS = /^ql-[\w-]+$/
const ALLOWED_STYLE_PROPS = ['color', 'background-color']

/**
 * @param {string} html
 * @returns {{ html: string, text: string, removed: string[] }}
 *   `text` is the visible text of the result; `removed` names the tags and
 *   attributes DOMPurify stripped (for warnings).
 */
export function sanitizeDescription(html) {
  const dompurify = getPurifier()
  if (!dompurify) {
    throw new Error('sanitizeDescription: DOMPurify is not available (no DOM)')
  }

  const clean = dompurify.sanitize(html, DESCRIPTION_SANITIZE_CONFIG)

  const removed = [...new Set(dompurify.removed.map((entry) => (
    entry.attribute
      ? `${entry.attribute.name} attribute`
      : `<${entry.element.nodeName.toLowerCase()}>`
  )))]
    // DOMPurify also records its own <body> wrapper and stray text/comment
    // nodes; they aren't worth a warning
    .filter((name) => !['<body>', '<#text>', '<#comment>'].includes(name))

  // `clean` is already sanitized; a <template> never runs scripts or loads resources
  const template = window.document.createElement('template')
  template.innerHTML = clean

  return { html: clean, text: template.content.textContent.trim(), removed }
}

/** False on the server (no DOM); true in the browser and in jsdom tests. */
export function isSanitizerAvailable() {
  return getPurifier() !== null
}

let purifier = null
function getPurifier() {
  if (purifier) return purifier
  if (typeof window === 'undefined') return null

  const instance = createDOMPurify(window)
  if (!instance.isSupported) return null

  instance.addHook('afterSanitizeAttributes', (node) => {
    if (node.hasAttribute('class')) {
      const kept = node.getAttribute('class').split(/\s+/).filter((c) => ALLOWED_CLASS.test(c))
      if (kept.length) node.setAttribute('class', kept.join(' '))
      else node.removeAttribute('class')
    }

    if (node.hasAttribute('style')) {
      const kept = ALLOWED_STYLE_PROPS
        .map((prop) => [prop, node.style.getPropertyValue(prop)])
        .filter(([, value]) => value)
        .map(([prop, value]) => `${prop}: ${value}`)
      if (kept.length) node.setAttribute('style', kept.join('; '))
      else node.removeAttribute('style')
    }

    if (node.tagName === 'A' && node.hasAttribute('target')) {
      node.setAttribute('rel', 'noopener noreferrer')
    }
  })

  purifier = instance
  return purifier
}
