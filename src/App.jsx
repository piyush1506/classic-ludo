import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import LobbyScreen from './components/LobbyScreen';
import MatchmakingRadar from './components/MatchmakingRadar';
import GameArena from './components/GameArena';
import OnlineModal from './components/OnlineModal';
import AuthModal from './components/AuthModal';
import MiniGamesAndModals from './components/MiniGamesAndModals';

function AppShell() {
  const { screen } = useApp();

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
