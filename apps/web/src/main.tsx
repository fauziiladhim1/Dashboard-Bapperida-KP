import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, createQueryClient, prefetchData, preloadPage } from '@/app/Aplikasi';
import './index.css';

preloadPage(location.pathname);
const client = createQueryClient();
void prefetchData(client, new URL(location.href));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App client={client} />
  </StrictMode>,
);
