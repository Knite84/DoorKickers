// The way into a mission, always in this order: choose the building, the mission there, your
// kit, then start. Shown on each screen on the way, with the step you are on marked.
const steps = [['building', 'Choose building'], ['mission', 'Choose mission'], ['kit', 'Choose kit'], ['start', 'Start']];
export function flowSteps(on) {
  const at = steps.findIndex(([id]) => id === on);
  return `<ol class="flow-steps" aria-label="Steps to start">${steps.map(([, name], i) => `<li${i === at ? ' aria-current="step"' : i < at ? ' class="is-done"' : ''}>${name}</li>`).join('')}</ol>`;
}

// Before these screens are finished there is no mission to bring a kit to.
export const kitCanOpen = screen => !['menu', 'buildings', 'missions', 'setup', 'loading'].includes(screen);
