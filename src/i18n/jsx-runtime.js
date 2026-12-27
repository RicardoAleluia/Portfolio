import * as runtime from 'react/jsx-runtime';

// React's own runtime, with the texts of the page's elements in the language chosen. (index.js says which: it is not
// imported, for the dev server packs this file by itself and would give it a copy of that one, with a language of its own.)
const t = text => globalThis.portfolioWords?.(text) ?? text;
const WORDS = ['title', 'placeholder', 'aria-label', 'alt'];
const said = child => (typeof child === 'string' ? t(child) : Array.isArray(child) && child.some(c => typeof c === 'string' || Array.isArray(c)) ? child.map(said) : child);
export const worded = (type, props) => {
  if ((typeof type !== 'string' && type !== runtime.Fragment) || props.translate === 'no') return props;
  let out = props;
  const set = (name, value) => {
    if (value === props[name]) return;
    if (out === props) out = { ...props };
    out[name] = value;
  };
  if (props.children !== undefined) set('children', said(props.children));
  WORDS.forEach(name => typeof props[name] === 'string' && set(name, t(props[name])));
  return out;
};
export const { Fragment } = runtime;
export const jsx = (type, props, key) => runtime.jsx(type, worded(type, props), key);
export const jsxs = (type, props, key) => runtime.jsxs(type, worded(type, props), key);
