import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PlayerProvider } from './context/PlayerContext';
import StageShell from './components/StageShell';
import MiniPlayer from './components/MiniPlayer';
import AppsPage from './pages/AppsPage';
import WatchlistPage from './pages/WatchlistPage';
import PlaylistPage from './pages/PlaylistPage';

function AppRoutes() {
  return (
    <StageShell>
      <Routes>
        <Route path="/" element={<div />} />
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
        <Route path="/playlist" element={<PlaylistPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </StageShell>
  );
}

export default function App() {
  return (
    <HashRouter>
      <PlayerProvider>
        <AppRoutes />
        <MiniPlayer />
      </PlayerProvider>
    </HashRouter>
  );
}
