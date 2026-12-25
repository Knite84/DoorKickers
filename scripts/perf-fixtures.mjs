// Fixture v1: scout images and live sweep/breach diagnostics are recorded in PERFORMANCE_RESULTS.md.
// Commit this exact file and the measurement harness before collecting baseline runs.
export const fixtureVersion = 'v1';
export const fixtures = {
  exterior: { map: 'newhaven', mapId: 'newhaven-01', player: [-3, 14.9], y: 2.67, yaw: -0.38, pitch: 0, weather: 'clear', timeOfDay: 'day', action: 'sweep' },
  interior: { map: 'martelli', mapId: 'martelli-01', player: [-2, -1.5], y: 3.2, yaw: 0, pitch: 0, weather: 'clear', timeOfDay: 'day', action: 'sweep' },
  breach: { map: 'newhaven', mapId: 'newhaven-01', player: [0.468, -1.95], y: 3.2, yaw: -2.036151876064954, pitch: 0, weather: 'clear', timeOfDay: 'day', action: 'breach',
    bursts: [
      { at: 5, seconds: 1, target: [5.148, 4.85, -0.95] },
      { at: 20, seconds: 1, target: [5.148, 4.85, 0.4] },
      { at: 35, seconds: 1, target: [5.148, 4.85, 1.4] },
    ] },
  rain: { map: 'newhaven', mapId: 'newhaven-01', player: [-3, 14.9], y: 2.67, yaw: -0.38, pitch: 0, weather: 'rain', timeOfDay: 'dusk', action: 'sweep' },
  control: { map: 'courtyard', mapId: 'courtyard-01', player: [-10, 8], y: 0, yaw: -0.55, pitch: 0, weather: 'clear', timeOfDay: 'day', action: 'sweep' },
};
