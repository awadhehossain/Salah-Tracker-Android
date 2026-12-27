import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are bundled with the app (no Google Fonts request), so they also work offline.
import '@fontsource/outfit/400.css'
import '@fontsource/outfit/500.css'
import '@fontsource/outfit/600.css'
import '@fontsource/outfit/700.css'
import '@fontsource/outfit/800.css'
import '@fontsource/amiri/400.css'
import './styles.css'
import App from './App.tsx'
import { isNative } from './lib/platform'
import { initBackButton } from './lib/backButton'

if (isNative) {
  document.documentElement.classList.add('is-native')
  initBackButton()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
