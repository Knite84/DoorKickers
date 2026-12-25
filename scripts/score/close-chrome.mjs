// Browser.close can close the debugging socket before replying. Bound the
// wait so callers can still shut down their server and remove the profile.
export async function closeChrome({ send, socket, chrome }, timeoutMs = 1500) {
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(() => send('Browser.close')).catch(() => {}),
      new Promise(resolve => { timer = setTimeout(resolve, timeoutMs); }),
    ]);
  } finally {
    clearTimeout(timer);
    try { socket.close(); } catch { /* The browser may already be gone. */ }
    try { chrome.kill(); } catch { /* The process may already be gone. */ }
  }
  // Windows can hold the profile briefly after the browser exits.
  await new Promise(resolve => setTimeout(resolve, 500));
}
