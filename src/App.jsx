import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import LobbyScreen from './components/LobbyScreen';
import MatchmakingRadar from './components/MatchmakingRadar';
import GameArena from './components/GameArena';
import OnlineModal from './components/OnlineModal';
import AuthModal from './components/AuthModal';
import MiniGamesAndModals from './components/MiniGamesAndModals';
import { initAdMob, showLobbyBanner, hideLobbyBanner } from './utils/admob';

function AppShell() {
  const { screen } = useApp();

  useEffect(() => {
    initAdMob();
  }, []);

  useEffect(() => {
    if (screen === 'lobby') {
      const t = setTimeout(() => showLobbyBanner(), 350);
      return () => clearTimeout(t);
    }
    hideLobbyBanner();
  }, [screen]);

  return (
    <>
      {screen === 'lobby' && <LobbyScreen />}
      {screen === 'matchmaking' && <MatchmakingRadar />}
      {screen === 'game' && <GameArena />}

      <OnlineModal />
      <AuthModal />
      <MiniGamesAndModals />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
