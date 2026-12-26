// The way into a mission, always in this order, from the moment the page opens: where to go,
// what to do there, how to go about it, and what to bring. Shown on each screen on the way, with the step you are on marked.
const steps = [['location', 'Choose location'], ['objective', 'Choose objective'], ['plan', 'Plan operation'], ['kit', 'Choose kit']];
export function flowSteps(on) {
  const at = steps.findIndex(([id]) => id === on);
  return `<ol class="flow-steps" aria-label="Steps to start">${steps.map(([, name], i) => `<li${i === at ? ' aria-current="step"' : i < at ? ' class="is-done"' : ''}>${name}</li>`).join('')}</ol>`;
}

// Before these screens are finished there is no mission to bring a kit to.
export const kitCanOpen = screen => !['buildings', 'missions', 'setup', 'loading'].includes(screen);
