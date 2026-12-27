import * as runtime from 'react/jsx-dev-runtime';
import { worded } from './jsx-runtime.js';

export const { Fragment } = runtime;
export const jsxDEV = (type, props, ...rest) => runtime.jsxDEV(type, worded(type, props), ...rest);
