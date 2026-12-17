// A fresh content URL lets published edits appear without waiting for an older cached copy.
const contentScript = document.createElement('script');
contentScript.src = `content.js?v=${Date.now()}`;
contentScript.onload = () => { const appScript = document.createElement('script'); appScript.src = 'app.js?v=10'; document.body.append(appScript); };
contentScript.onerror = () => { document.querySelector('#app').textContent = 'The portfolio could not be loaded. Please refresh the page.'; };
document.body.append(contentScript);
