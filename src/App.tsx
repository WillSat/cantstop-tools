import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SiteLayout } from './components/layout/SiteLayout';
import { ToastProvider } from './components/ui/Toast';
import { HomePage } from './pages/HomePage';
import { ConverterPage } from './pages/ConverterPage';
import { ImageCropperPage } from './pages/ImageCropperPage';
import { EncoderPage } from './pages/EncoderPage';
import { TimestampPage } from './pages/TimestampPage';
import { SpectrogramPage } from './pages/SpectrogramPage';
import { MetronomePage } from './pages/MetronomePage';
import { SymbolsPage } from './pages/SymbolsPage';
import { RegexPage } from './pages/RegexPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { I18nProvider, useLanguage } from './i18n/I18nProvider';

function AppRoutes() {
  const { language } = useLanguage();

  return (
    <div data-language={language}>
      <Routes>
        <Route element={<SiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="image-converter" element={<ConverterPage />} />
          <Route path="image-cropper" element={<ImageCropperPage />} />
          <Route path="encoder" element={<EncoderPage />} />
          <Route path="timestamp" element={<TimestampPage />} />
          <Route path="spectrogram" element={<SpectrogramPage />} />
          <Route path="metronome" element={<MetronomePage />} />
          <Route path="symbols" element={<SymbolsPage />} />
          <Route path="regex" element={<RegexPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}
