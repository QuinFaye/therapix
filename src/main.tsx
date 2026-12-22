import { createRoot } from 'react-dom/client';
import '@fontsource/geist-sans/400.css';
import '@fontsource/geist-sans/500.css';
import '@fontsource/geist-sans/600.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/sniglet/800.css';
import './styles.css';
import App from './App';
import ErrorScreen from './components/ErrorScreen';

// StrictMode is left out on purpose: it starts screens twice in development,
// which would open the microphone twice on the recording screen.
createRoot(document.getElementById('root')!).render(<ErrorScreen><App /></ErrorScreen>);
