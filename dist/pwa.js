(() => {
  const status = document.getElementById('offline-status');
  const install = document.getElementById('install-app');
  let prompt = null;
  const setStatus = (message, ready = false) => {
    status.textContent = message;
    status.dataset.ready = String(ready);
  };

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    install.hidden = false;
  });
  install.addEventListener('click', async () => {
    if (!prompt) return;
    const event = prompt;
    prompt = null;
    install.hidden = true;
    try { await event.prompt(); } catch { /* Native install prompt can be cancelled. */ }
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    install.hidden = true;
  });
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    setStatus('Offline installation requires a supported browser.');
    return;
  }

  // Ask the controlling worker whether its complete application cache is intact.
  async function checkReady() {
    const worker = navigator.serviceWorker.controller;
    if (!worker) return;
    const channel = new MessageChannel();
    const timeout = setTimeout(() => {
      channel.port1.close();
      setStatus('Offline access could not be verified. Reopen online to retry.');
    }, 4000);
    channel.port1.onmessage = event => {
      clearTimeout(timeout);
      channel.port1.close();
      if (event.data?.ready === true) {
        setStatus(navigator.onLine ? 'Offline ready' : 'Offline mode', true);
      } else {
        setStatus('Offline files missing. Reopen online to restore.');
      }
    };
    worker.postMessage({type: 'CHECK_OFFLINE_READY'}, [channel.port2]);
  }

  navigator.serviceWorker.addEventListener('controllerchange', checkReady);
  window.addEventListener('online', checkReady);
  window.addEventListener('offline', checkReady);
  navigator.serviceWorker.register('./sw.js', {scope: './', updateViaCache: 'none'})
    .then(registration => {
      const observe = worker => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'redundant' && !navigator.serviceWorker.controller)
            setStatus('Offline setup failed. Reopen online to retry.');
          if (worker.state === 'activated') checkReady();
        });
      };
      observe(registration.installing);
      registration.addEventListener('updatefound', () => observe(registration.installing));
      checkReady();
    })
    .catch(() => {
      if (navigator.serviceWorker.controller) checkReady();
      else setStatus('Offline setup unavailable. Reopen online to retry.');
    });
})();
