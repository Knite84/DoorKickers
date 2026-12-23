// Works out the light field away from the thread that draws the game (src/light-field.js).
import { createLightBaker } from './light-field.js';

const bake = createLightBaker();
self.addEventListener('message', ({ data }) => {
  const result = bake(data);
  if (result) self.postMessage(result, [result.field.buffer]);
});
