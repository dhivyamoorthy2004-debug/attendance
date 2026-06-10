import { jsonrepair } from 'jsonrepair'

// ---------------------------------------------------------------------------
// Code-fence stripping
// ---------------------------------------------------------------------------

const CODE_FENCE_RE = /^```(?:json|JSON)?\s*\n?([\s\S]+?)\n?```\s*$/

function stripCodeFence(text) {
  const trimmed = text.trim()
  // Full code-fence wrap: ```json ... ```
  const m = CODE_FENCE_RE.exec(trimmed)
  if (m) return m[1].trim()
  // Trailing-only fence: LLM emits {"type":"response",...}\n```
  // This happens when the LLM wraps its structured block in a fence but the
  // opening ``` was never emitted (or was consumed by the separator split).
  return trimmed.replace(/\n?```[a-zA-Z]*\s*$/, '').trim()
}

// ---------------------------------------------------------------------------
// Function-literal extraction & restoration
// ---------------------------------------------------------------------------

const FN_PLACEHOLDER_PREFIX = '__FN_PLACEHOLDER_'

/**
 * Scan `text` for bare JavaScript function expressions (which are illegal JSON).
 * Each one is replaced with a JSON-safe string placeholder like
 *   "__FN_PLACEHOLDER_0__"
 * The extracted source strings are collected into `fnStore` (mutated in place)
 * so they can be reconstructed after parsing.
 *
 * Handles:
 *  - named:    function name(a, b) { ... }
 *  - anonymous: function(a, b) { ... }
 *  - arrow:    (a, b) => { ... }  /  a => expr
 *
 * The function body may contain nested braces and string literals; we track
 * depth correctly so we never cut off early.
 */
function extractFunctions(text, fnStore) {
  const out = []
  let i = 0
  // Track whether we are currently inside a JSON double-quoted string so we
  // never mistake a string-wrapped function literal (e.g. "formatter":
  // "function(val){...}") for a bare function expression.  String-wrapped
  // functions are handled later by restoreFunctions' string detection.
  let inJsonStr = false
  let jsonStrEsc = false

  // Matches the start of a function expression at position i.
  // Returns the index just after the closing brace (or end of arrow expr),
  // or -1 if not a function here.
  function tryScanFunction(pos) {
    const rest = text.slice(pos)

    // --- Classic `function` keyword ---
    if (rest.startsWith('function')) {
      let j = pos + 8
      // Optional function name
      while (j < text.length && /\s/.test(text[j])) j++
      // Skip name chars (identifier)
      while (j < text.length && /[\w$]/.test(text[j])) j++
      // Skip optional whitespace then param list
      while (j < text.length && text[j] !== '(') j++
      if (j >= text.length) return -1
      // Scan past the param list, tracking parens
      let pDepth = 0
      while (j < text.length) {
        if (text[j] === '(') pDepth++
        else if (text[j] === ')') { pDepth--; if (pDepth === 0) { j++; break } }
        j++
      }
      // Skip whitespace then expect '{'
      while (j < text.length && /\s/.test(text[j])) j++
      if (j >= text.length || text[j] !== '{') return -1
      // Scan the body tracking brace depth, respecting strings
      return scanBody(j)
    }

    // --- Arrow function `(...) => ...` or `ident => ...` ---
    // We only pick these up when they're preceded by `: ` (JSON value position)
    // Look ahead: identifier or (params) followed by =>
    const arrowMatch = /^(\w+|\([^)]*\))\s*=>/.exec(rest)
    if (arrowMatch) {
      let j = pos + arrowMatch[0].length
      while (j < text.length && /\s/.test(text[j])) j++
      if (j < text.length && text[j] === '{') {
        return scanBody(j)
      }
      // Expression body: scan to next unquoted comma or } at depth 0
      // This is trickier — for safety collect up to next newline or comma
      let end = j
      while (end < text.length && text[end] !== ',' && text[end] !== '\n' && text[end] !== '}') end++
      return end
    }

    return -1
  }

  // Scan a brace-delimited function body starting at `{`, return index after `}`
  function scanBody(start) {
    let depth = 0
    let j = start
    let inStr = false
    let strChar = ''
    let esc = false
    while (j < text.length) {
      const ch = text[j]
      if (esc) { esc = false; j++; continue }
      if (ch === '\\') { esc = true; j++; continue }
      if (inStr) {
        if (ch === strChar) inStr = false
        j++; continue
      }
      if (ch === '"' || ch === "'" || ch === '`') { inStr = true; strChar = ch; j++; continue }
      if (ch === '{') depth++
      else if (ch === '}') {
        depth--
        if (depth === 0) { j++; break }
      }
      j++
    }
    return j
  }

  while (i < text.length) {
    const ch = text[i]

    // ---- Maintain JSON string state ----
    if (jsonStrEsc) {
      jsonStrEsc = false
      out.push(ch)
      i++
      continue
    }
    if (inJsonStr) {
      if (ch === '\\') jsonStrEsc = true
      else if (ch === '"') inJsonStr = false
      out.push(ch)
      i++
      continue
    }
    if (ch === '"') {
      inJsonStr = true
      out.push(ch)
      i++
      continue
    }

    // ---- Function detection (only outside JSON strings) ----

    // Check for `function` keyword — lookbehind must be whitespace/colon/comma/bracket
    // (never `"` because a `"` would have switched inJsonStr on above)
    if (
      text.slice(i, i + 8) === 'function' &&
      (i === 0 || /[\s:,\[]/.test(text[i - 1]))
    ) {
      const end = tryScanFunction(i)
      if (end > i) {
        const fnSrc = text.slice(i, end).trim()
        const idx = fnStore.length
        fnStore.push(fnSrc)
        out.push(`"${FN_PLACEHOLDER_PREFIX}${idx}__"`)
        i = end
        continue
      }
    }

    // Check for arrow function after `: ` — look back for colon
    if (
      i > 0 && /[\s:,\[]/.test(text[i - 1]) &&
      /^(\w+|\([^)]*\))\s*=>/.test(text.slice(i))
    ) {
      const end = tryScanFunction(i)
      if (end > i) {
        const fnSrc = text.slice(i, end).trim()
        const idx = fnStore.length
        fnStore.push(fnSrc)
        out.push(`"${FN_PLACEHOLDER_PREFIX}${idx}__"`)
        i = end
        continue
      }
    }

    out.push(ch)
    i++
  }

  return out.join('')
}

/**
 * Convert a function source string (as the LLM wrote it) to a real JS function.
 * Supports:
 *  - `function(a,b){ ... }`         → new Function('a','b', body)
 *  - `function name(a,b){ ... }`    → same
 *  - `(a,b) => expr`                → new Function('a','b', 'return expr')
 *  - `a => expr`                    → new Function('a', 'return expr')
 */
function fnSrcToFunction(src) {
  src = src.trim()
  try {
    // Wrap in parens and eval — safest way to handle all syntaxes
    // eslint-disable-next-line no-new-func
    return new Function(`return (${src})`)()
  } catch (e) {
    // Fallback: try wrapping body manually
    try {
      // classic function(...){}
      const classicMatch = /^function\s*\w*\s*\(([^)]*)\)\s*\{([\s\S]*)\}\s*$/.exec(src)
      if (classicMatch) {
        const args = classicMatch[1].split(',').map(a => a.trim()).filter(Boolean)
        // eslint-disable-next-line no-new-func
        return new Function(...args, classicMatch[2])
      }
    } catch { /* ignore */ }
    // Last resort: return identity function so chart doesn't crash
    return (val) => val
  }
}

/**
 * Walk a parsed object and replace all placeholder strings with real functions.
 */
function restoreFunctions(obj, fnStore) {
  if (obj === null || obj === undefined) return obj
  if (typeof obj === 'string') {
    const m = new RegExp(`^${FN_PLACEHOLDER_PREFIX}(\\d+)__$`).exec(obj)
    if (m) {
      const idx = parseInt(m[1], 10)
      if (idx < fnStore.length) return fnSrcToFunction(fnStore[idx])
    }
    // Also convert string-wrapped function literals — the LLM sometimes wraps
    // formatter functions in quotes: "formatter": "function(val){...}"
    const trimmed = obj.trim()
    if (/^function[\s(]/.test(trimmed) || /^(?:\w+|\([^)]*\))\s*=>/.test(trimmed)) {
      return fnSrcToFunction(trimmed)
    }
    return obj
  }
  if (Array.isArray(obj)) return obj.map(item => restoreFunctions(item, fnStore))
  if (typeof obj === 'object') {
    const result = {}
    for (const [k, v] of Object.entries(obj)) {
      result[k] = restoreFunctions(v, fnStore)
    }
    return result
  }
  return obj
}

// ---------------------------------------------------------------------------
// Misplaced-component rescue
// ---------------------------------------------------------------------------

/**
 * Scan sanitized text for a component object of the given type.
 * Used to rescue components that the LLM placed OUTSIDE message.components
 * (e.g., as a top-level sibling of "message" in the response object).
 */
function tryRescueComponent(sanitized, fnStore, componentType) {
  const typeRe = new RegExp(`"type"\\s*:\\s*"${componentType}"`)
  const m = typeRe.exec(sanitized)
  if (!m) return null

  // Scan backward from the match to find the opening { of the component object
  let start = m.index - 1
  while (start >= 0 && /\s/.test(sanitized[start])) start--
  if (start < 0 || sanitized[start] !== '{') return null

  // Scan forward to find the matching closing }
  let depth = 0, i = start, inStr = false, esc = false
  while (i < sanitized.length) {
    const ch = sanitized[i]
    if (esc) { esc = false; i++; continue }
    if (ch === '\\') { esc = true; i++; continue }
    if (ch === '"') { inStr = !inStr; i++; continue }
    if (!inStr) {
      if (ch === '{') depth++
      else if (ch === '}') { depth--; if (depth === 0) { i++; break } }
    }
    i++
  }

  const objStr = sanitized.slice(start, i)
  try {
    const comp = restoreFunctions(JSON.parse(jsonrepair(objStr)), fnStore)
    if (comp && comp.type === componentType) return comp
  } catch { /* ignore */ }
  return null
}

/** Component types that may be misplaced outside message.components. */
const RESCUABLE_TYPES = ['apex-chart', 'table', 'mermaid']

/**
 * Check parsed object for missing visual component types and rescue them
 * by scanning the original sanitized text.
 */
function withRescuedComponents(sanitized, fnStore, parsed) {
  const components = parsed.message?.components
  if (!Array.isArray(components)) return parsed

  const existingTypes = new Set(components.map(c => c?.type))
  const rescued = []

  for (const type of RESCUABLE_TYPES) {
    if (existingTypes.has(type)) continue
    const comp = tryRescueComponent(sanitized, fnStore, type)
    if (comp) rescued.push(comp)
  }

  if (rescued.length === 0) return parsed
  return {
    ...parsed,
    message: { ...parsed.message, components: [...components, ...rescued] },
  }
}

/**
 * Slow-path extraction + rescue: scan the "components" array for complete
 * objects one-by-one, then rescue any RESCUABLE_TYPES missing from the array.
 *
 * This is used both by extractComponents (streaming slow path) and as the
 * last-resort fallback in tryParseAssistantJSON when the outer JSON is too
 * malformed for jsonrepair to preserve the {type:"response"} schema.
 */
function slowExtractAndRescue(sanitized, fnStore) {
  const components = []

  const match = /"components"\s*:\s*\[/.exec(sanitized)
  if (match) {
    const arrayStart = sanitized.indexOf('[', match.index)
    if (arrayStart !== -1) {
      let i = arrayStart + 1

      outer: while (i < sanitized.length) {
        while (i < sanitized.length && /[\s,]/.test(sanitized[i])) i++
        if (i >= sanitized.length || sanitized[i] === ']') break
        if (sanitized[i] !== '{') break

        const objStart = i
        let depth = 0, inString = false, esc = false

        while (i < sanitized.length) {
          const ch = sanitized[i]
          if (esc) { esc = false; i++; continue }
          if (ch === '\\') { esc = true; i++; continue }
          if (ch === '"') { inString = !inString; i++; continue }
          if (!inString) {
            if (ch === '{') depth++
            else if (ch === '}') {
              depth--
              if (depth === 0) {
                const objStr = sanitized.slice(objStart, i + 1)
                try {
                  const comp = restoreFunctions(JSON.parse(jsonrepair(objStr)), fnStore)
                  components.push(comp)
                } catch {
                  break outer // malformed — stop
                }
                i++
                break
              }
            }
          }
          i++
        }
      }
    }
  }

  // Rescue any RESCUABLE_TYPES that are missing from the components array
  // (e.g. apex-chart placed outside "components" by the LLM)
  const existingTypes = new Set(components.map(c => c?.type))
  for (const type of RESCUABLE_TYPES) {
    if (!existingTypes.has(type)) {
      const comp = tryRescueComponent(sanitized, fnStore, type)
      if (comp) components.push(comp)
    }
  }

  return components
}



/**
 * Full sanitisation pass before JSON.parse:
 *  1. Extract JS function expressions → placeholder strings (saved in fnStore)
 *  2. Replace single-quoted string values with double-quoted
 * Returns { sanitized: string, fnStore: string[] }
 */
function sanitize(text) {
  const fnStore = []
  let s = extractFunctions(text, fnStore)
  // : 'value'  →  : "value"
  s = s.replace(/:\s*'([^'\\]*)'/g, ': "$1"')
  return { sanitized: s, fnStore }
}

// ---------------------------------------------------------------------------
// Full parse
// ---------------------------------------------------------------------------

/**
 * Attempt a full parse of a complete (non-streaming) response.
 * Strips code fences, sanitizes JS quirks, then uses jsonrepair.
 * Returns the parsed object when it matches the response schema, else null.
 * Function literals inside chart configs are converted to real JS functions.
 */
export function tryParseAssistantJSON(text) {
  if (!text || typeof text !== 'string') return null
  const { sanitized, fnStore } = sanitize(stripCodeFence(text))
  if (!sanitized.startsWith('{')) return null
  try {
    const parsed = JSON.parse(jsonrepair(sanitized))
    if (parsed?.type === 'response' && Array.isArray(parsed.message?.components)) {
      const restored = restoreFunctions(parsed, fnStore)
      return withRescuedComponents(sanitized, fnStore, restored)
    }
  } catch { /* fall through */ }

  // Fallback: the outer JSON was too malformed for jsonrepair to preserve the
  // {type:"response"} schema (e.g. jsonrepair merged a sibling object and
  // overwrote "type", or the parse threw entirely). Build a valid response
  // from whatever components we can extract + any rescued misplaced types.
  const components = slowExtractAndRescue(sanitized, fnStore)
  if (components.length > 0) return { type: 'response', message: { components } }
  return null
}

// ---------------------------------------------------------------------------
// Partial / streaming extraction
// ---------------------------------------------------------------------------

/**
 * Extract as many *complete* component objects as possible from a
 * partial (still-streaming) JSON string.
 *
 * Algorithm:
 *  1. Fast path — try a full parse first (works once streaming is done).
 *  2. Slow path — locate the "components" array then walk character-by-
 *     character tracking brace depth, respecting string literals, to pull out
 *     each fully-closed component object individually.
 *
 * Returns { components: [...], complete: bool } or null.
 *   complete = true  → full parse succeeded; all components are present.
 *   complete = false → partial; more components may arrive.
 */
export function extractComponents(text) {
  if (!text || typeof text !== 'string') return null
  const { sanitized, fnStore } = sanitize(stripCodeFence(text))
  if (!sanitized.startsWith('{')) return null

  // Fast path: full parse
  try {
    const parsed = JSON.parse(jsonrepair(sanitized))
    if (parsed?.type === 'response' && Array.isArray(parsed.message?.components)) {
      const restored = withRescuedComponents(
        sanitized, fnStore, restoreFunctions(parsed, fnStore)
      )
      return { components: restored.message.components, complete: true }
    }
  } catch { /* partial JSON — fall through to slow path */ }

  // Slow path + rescue
  const components = slowExtractAndRescue(sanitized, fnStore)
  return components.length > 0 ? { components, complete: false } : null
}

// ---------------------------------------------------------------------------
// Detection helper
// ---------------------------------------------------------------------------

/**
 * True if the streamed text looks like it will become a JSON structured response.
 * Accounts for the LLM opening with a ```json code fence.
 */
export function looksLikeJSON(text) {
  if (!text) return false
  const t = text.trim()
  return (
    t.startsWith('{') ||
    t.startsWith('[') ||
    t.startsWith('```json') ||
    t.startsWith('```JSON') ||
    t.startsWith('```\n{')
  )
}

/**
 * Detect an embedded {"type":"response"...} block inside prose text that was
 * NOT prefixed with the ~$~$~$ separator (LLM forgot the separator).
 *
 * Returns [textBefore, jsonBlock] if a block is found with non-empty prose
 * before it, otherwise returns null.
 *
 * The brace-depth scanner correctly handles bare JS function literals because
 * their inner braces always balance, keeping the overall depth count accurate.
 */
export function splitAtEmbeddedJSON(text) {
  if (!text) return null

  // Match the opening of a response JSON object anywhere in the text
  const markerRe = /\{\s*"type"\s*:\s*"response"/
  const m = markerRe.exec(text)
  if (!m) return null

  const jsonStart = m.index
  // Only treat as embedded if there\'s meaningful prose before it
  const before = text.slice(0, jsonStart)
  if (!before.trim()) return null

  // Scan forward from jsonStart to find the matching closing brace.
  // Track string literals to avoid counting braces inside "..." values.
  // Bare function literals (not inside strings) have balanced braces so depth
  // counting still works correctly even with nested function bodies.
  let depth = 0, i = jsonStart, inStr = false, esc = false
  while (i < text.length) {
    const ch = text[i]
    if (esc) { esc = false; i++; continue }
    if (ch === '\\') { esc = true; i++; continue }
    if (ch === '"') { inStr = !inStr; i++; continue }
    if (!inStr) {
      if (ch === '{') depth++
      else if (ch === '}') { depth--; if (depth === 0) { i++; break } }
    }
    i++
  }

  if (depth !== 0) {
    // The JSON block runs to the end of text without a balanced closing brace.
    // This happens when the LLM truncated the output (missing closing braces).
    // Take everything from jsonStart to end and let jsonrepair add the missing
    // closing braces — don't return null here.
    if (depth > 0) {
      const jsonBlock = text.slice(jsonStart)
      return [before.trimEnd(), jsonBlock]
    }
    return null  // more closing braces than opening — malformed, give up
  }
  const jsonBlock = text.slice(jsonStart, i)
  return [before.trimEnd(), jsonBlock]
}
