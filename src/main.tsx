import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/newsreader/wght-italic.css';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './app/style.css';
import { boot } from './store/app';

createRoot(document.getElementById('root')!).render(<App />);
void boot();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Embedded copies of the page may refuse service workers. The app then works online only.
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
