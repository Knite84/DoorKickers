// The way into a mission, always in this order: choose the map, choose your kit, start.
// Shown at the top of each screen on the way there, with the step you are on marked.
const steps = ['Choose map', 'Choose kit', 'Start'];
export const flowSteps = at => `<ol class="flow-steps" aria-label="Steps to start">${steps.map((name, i) => `<li${i === at ? ' aria-current="step"' : i < at ? ' class="is-done"' : ''}>${name}</li>`).join('')}</ol>`;

// Before these screens are finished there is no map to bring a kit to.
export const kitCanOpen = screen => !['menu', 'missions', 'setup', 'loading'].includes(screen);
