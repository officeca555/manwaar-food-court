import { createRoot } from 'react-dom/client';
import AmritsariMenu from './AmritsariMenu';

// No <StrictMode>: it mounts effects twice in development, and the menu must start exactly once.
createRoot(document.getElementById('mw-react-root')!).render(<AmritsariMenu />);
