import { lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { SiteLayout } from './components/layout/SiteLayout';
import { ToastProvider } from './components/ui/Toast';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { I18nProvider, useLanguage } from './i18n/I18nProvider';

const ConverterPage = lazy(() =>
  import('./pages/ConverterPage').then((module) => ({ default: module.ConverterPage })),
);
const ImageCropperPage = lazy(() =>
  import('./pages/ImageCropperPage').then((module) => ({ default: module.ImageCropperPage })),
);
const EncoderPage = lazy(() =>
  import('./pages/EncoderPage').then((module) => ({ default: module.EncoderPage })),
);
const TimestampPage = lazy(() =>
  import('./pages/TimestampPage').then((module) => ({ default: module.TimestampPage })),
);
const SpectrogramPage = lazy(() =>
  import('./pages/SpectrogramPage').then((module) => ({ default: module.SpectrogramPage })),
);
const MetronomePage = lazy(() =>
  import('./pages/MetronomePage').then((module) => ({ default: module.MetronomePage })),
);
const SymbolsPage = lazy(() =>
  import('./pages/SymbolsPage').then((module) => ({ default: module.SymbolsPage })),
);
const RegexPage = lazy(() =>
  import('./pages/RegexPage').then((module) => ({ default: module.RegexPage })),
);
const ChmodPage = lazy(() =>
  import('./pages/ChmodPage').then((module) => ({ default: module.ChmodPage })),
);
const FancyTextPage = lazy(() =>
  import('./pages/FancyTextPage').then((module) => ({ default: module.FancyTextPage })),
);
const BaseConverterPage = lazy(() =>
  import('./pages/BaseConverterPage').then((module) => ({ default: module.BaseConverterPage })),
);
const CsvJsonPage = lazy(() =>
  import('./pages/CsvJsonPage').then((module) => ({ default: module.CsvJsonPage })),
);
const CalculatorPage = lazy(() =>
  import('./pages/CalculatorPage').then((module) => ({ default: module.CalculatorPage })),
);
const ReactionTestPage = lazy(() =>
  import('./pages/ReactionTestPage').then((module) => ({ default: module.ReactionTestPage })),
);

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
          <Route path="chmod" element={<ChmodPage />} />
          <Route path="fancy-text" element={<FancyTextPage />} />
          <Route path="base-converter" element={<BaseConverterPage />} />
          <Route path="csv-json" element={<CsvJsonPage />} />
          <Route path="calculator" element={<CalculatorPage />} />
          <Route path="reaction-test" element={<ReactionTestPage />} />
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
