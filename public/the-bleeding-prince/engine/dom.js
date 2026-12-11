/*
 * The smallest DOM helper that makes the rest readable. No framework (brief §7:
 * don't introduce an unnecessary one). `el(tag, props, children)` builds an
 * element; `onclick`/`onchange` props become listeners, everything else an
 * attribute; children are strings or nodes.
 */

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

export function mount(parent, ...nodes) { clear(parent); parent.append(...nodes.filter(Boolean)); }
