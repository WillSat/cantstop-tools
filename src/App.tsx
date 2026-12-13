import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SiteLayout } from './components/layout/SiteLayout';
import { ToastProvider } from './components/ui/Toast';
import { PwaProvider } from './components/pwa/PwaProvider';
import { PwaUpdateBanner } from './components/pwa/PwaUpdateBanner';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { I18nProvider, useLanguage } from './i18n/I18nProvider';
import { languageFromPath } from './lib/site';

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
const ImageStudioPage = lazy(() =>
  import('./pages/ImageStudioPage').then((module) => ({ default: module.ImageStudioPage })),
);
const SuperResolutionPage = lazy(() =>
  import('./pages/SuperResolutionPage').then((module) => ({
    default: module.SuperResolutionPage,
  })),
);
const PdfPage = lazy(() =>
  import('./pages/PdfPage').then((module) => ({ default: module.PdfPage })),
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((module) => ({ default: module.AboutPage })),
);
const LatexPage = lazy(() =>
  import('./pages/LatexPage').then((module) => ({ default: module.LatexPage })),
);
const ColorPage = lazy(() =>
  import('./pages/ColorPage').then((module) => ({ default: module.ColorPage })),
);
const MindMapPage = lazy(() =>
  import('./pages/MindMapPage').then((module) => ({ default: module.MindMapPage })),
);

function AppRoutes() {
  const { language } = useLanguage();

  return (
    <div data-language={language}>
      <Routes>
        <Route
          path="mindmap"
          element={
            <Suspense fallback={<div className="fixed inset-0 bg-[#e7e6e1]" />}>
              <MindMapPage />
            </Suspense>
          }
        />
        <Route element={<SiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="image" element={<ImageStudioPage />} />
          <Route path="super-resolution" element={<SuperResolutionPage />} />
          <Route path="image-converter" element={<Navigate to="/image?tab=convert" replace />} />
          <Route path="image-cropper" element={<Navigate to="/image?tab=crop" replace />} />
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
          <Route path="pdf" element={<PdfPage />} />
          <Route path="latex" element={<LatexPage />} />
          <Route path="color" element={<ColorPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </div>
  );
}

export function App() {
  const basename =
    typeof window !== 'undefined' && languageFromPath(window.location.pathname) === 'zh'
      ? '/zh'
      : undefined;

  return (
    <I18nProvider>
      <BrowserRouter basename={basename}>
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
