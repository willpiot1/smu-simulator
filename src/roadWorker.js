import { weld } from './weld.js';

self.onmessage = ({ data }) => {
  const result = weld(data);
  const arrays = result ? [...Object.values(result.output), result.index] : [];
  self.postMessage(result, arrays.map(a => a.buffer));
};
