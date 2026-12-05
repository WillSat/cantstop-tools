import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SiteLayout } from './components/layout/SiteLayout';
import { ToastProvider } from './components/ui/Toast';
import { PwaProvider } from './components/pwa/PwaProvider';
import { PwaUpdateBanner } from './components/pwa/PwaUpdateBanner';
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
const CalculatorPage = lazy(() =>
  import('./pages/CalculatorPage').then((module) => ({ default: module.CalculatorPage })),
);
const CrontabPage = lazy(() =>
  import('./pages/CrontabPage').then((module) => ({ default: module.CrontabPage })),
);
const DataConverterPage = lazy(() =>
  import('./pages/DataConverterPage').then((module) => ({
    default: module.DataConverterPage,
  })),
);
const ReactionTestPage = lazy(() =>
  import('./pages/ReactionTestPage').then((module) => ({ default: module.ReactionTestPage })),
);
const SchulteTablePage = lazy(() =>
  import('./pages/SchulteTablePage').then((module) => ({ default: module.SchulteTablePage })),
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
          <Route path="data-converter" element={<DataConverterPage />} />
          <Route path="csv-json" element={<Navigate to="/data-converter" replace />} />
          <Route path="calculator" element={<CalculatorPage />} />
          <Route path="crontab" element={<CrontabPage />} />
          <Route path="config-converter" element={<Navigate to="/data-converter" replace />} />
          <Route path="reaction-test" element={<ReactionTestPage />} />
          <Route path="schulte-table" element={<SchulteTablePage />} />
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
          <PwaProvider>
            <AppRoutes />
            <PwaUpdateBanner />
          </PwaProvider>
        </ToastProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}
