import { isSanitizerAvailable, sanitizeDescription } from '@/helpers/event-prefill/sanitizeDescription'

const clean = (html) => sanitizeDescription(html).html

describe('sanitizeDescription', () => {
  it('is available in a DOM environment', () => {
    expect(isSanitizerAvailable()).toBe(true)
  })

  describe('strips dangerous markup', () => {
    it('removes <script> and reports it', () => {
      const result = sanitizeDescription('<p>hi</p><script>alert(1)</script>')
      expect(result.html).toBe('<p>hi</p>')
      expect(result.removed).toContain('<script>')
    })

    it('removes event-handler attributes', () => {
      expect(clean('<p onclick="alert(1)">hi</p>')).toBe('<p>hi</p>')
      expect(sanitizeDescription('<p onclick="alert(1)">hi</p>').removed).toEqual(['onclick attribute'])
    })

    it.each([
      'javascript:alert(1)',
      ' JaVaScRiPt:alert(1)',
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      'vbscript:msgbox(1)',
      '/relative/path'
    ])('removes href %s', (href) => {
      expect(clean(`<a href="${href}">x</a>`)).toBe('<a>x</a>')
    })

    it.each([
      ['<img src=x onerror=alert(1)>', '<img>'],
      ['<iframe src="https://evil.example"></iframe>', '<iframe>'],
      ['<style>body{display:none}</style>', '<style>'],
      ['<svg onload=alert(1)></svg>', '<svg>'],
      ['<form><input></form>', '<form>']
    ])('removes %s', (html, tag) => {
      const result = sanitizeDescription(`<p>ok</p>${html}`)
      expect(result.html).toBe('<p>ok</p>')
      expect(result.removed).toContain(tag)
    })

    it('drops classes that are not Quill (ql-*) classes', () => {
      expect(clean('<p class="ql-align-center evil big">x</p>')).toBe('<p class="ql-align-center">x</p>')
      expect(clean('<p class="evil">x</p>')).toBe('<p>x</p>')
    })

    it('keeps only color and background-color in style', () => {
      expect(clean('<span style="color: red; position: fixed; top: 0; background-color: rgb(255, 255, 0)">x</span>'))
        .toBe('<span style="color: red; background-color: rgb(255, 255, 0)">x</span>')
      expect(clean('<span style="position: fixed; background-image: url(https://evil.example/x.png)">x</span>'))
        .toBe('<span>x</span>')
    })

    it('drops data-* and aria-* attributes other than data-list', () => {
      expect(clean('<p data-foo="1" aria-label="x">x</p>')).toBe('<p>x</p>')
    })

    it('forces rel="noopener noreferrer" on links with a target', () => {
      expect(clean('<a href="https://ok.example" target="_blank" rel="opener">x</a>'))
        .toBe('<a href="https://ok.example" target="_blank" rel="noopener noreferrer">x</a>')
    })
  })

  describe('keeps formatting', () => {
    it.each([
      ['headings', '<h1>Heading 1</h1><h6>Heading 6</h6>'],
      ['bold, italic, underline, strike', '<p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s></p>'],
      ['blockquote', '<blockquote>quoted</blockquote>'],
      ['pre', '<pre class="ql-syntax">code</pre>'],
      ['code block', '<div class="ql-code-block-container"><div class="ql-code-block">let x = 1</div></div>'],
      ['editor lists (ordered and bullet)', '<ol><li data-list="ordered">one</li><li data-list="bullet">two</li></ol>'],
      ['plain bullet list', '<ul><li>a</li></ul>'],
      ['alignment and indent', '<p class="ql-align-right ql-indent-2">aligned</p>'],
      ['text and background colour', '<p><span style="color: rgb(230, 0, 0); background-color: rgb(255, 255, 0)">colour</span></p>'],
      ['https, http and mailto links', '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a> <a href="http://example.com">http</a> <a href="mailto:a@b.co">mail</a></p>'],
      ['line break', '<p>line<br>break</p>'],
      ['superscript, subscript, horizontal rule', '<p>7<sup>th</sup> annual, H<sub>2</sub>O</p><hr><p>after</p>'],
      ['tel link', '<p><a href="tel:+1-859-555-0100">call</a></p>'],
      ['inline quote', '<p>She said <q>come early</q></p>']
    ])('%s', (label, html) => {
      const result = sanitizeDescription(html)
      expect(result.html).toBe(html)
      expect(result.removed).toEqual([])
    })
  })

  it('returns the visible text', () => {
    expect(sanitizeDescription('<p>  Hello <b>world</b> </p>').text).toBe('Hello world')
    expect(sanitizeDescription('<script>alert(1)</script><img src=x>').text).toBe('')
  })
})
