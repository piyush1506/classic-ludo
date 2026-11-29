import React, { useState } from 'react';
import { Crown, Gift, LogOut, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { sounds } from '../utils/audio';
import { AVATAR_LIST, AvatarPortrait, resolveAvatarId } from '../utils/avatars';

export default function AuthModal() {
  const { activeModal, setActiveModal, user, loginGoogle, loginManual, registerManual, logoutToGuest, showToast } = useApp();
  const [tab, setTab] = useState('google');

  const [googleName, setGoogleName] = useState('');
  const [googleMsg, setGoogleMsg] = useState('');

  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginMsg, setLoginMsg] = useState({ text: '', isErr: false });

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regAvatar, setRegAvatar] = useState(resolveAvatarId(user.avatar));
  const [regMsg, setRegMsg] = useState({ text: '', isErr: false });
  const [loading, setLoading] = useState(false);

  if (activeModal !== 'auth') return null;

  const handleClose = () => {
    sounds.playClick();
    setActiveModal(null);
  };

  const handleGoogleSubmit = async () => {
    sounds.playClick();
    const display = (googleName || user.username || 'Rohan J.').trim();
    if (display.length < 2) {
      setGoogleMsg('Please enter your Google display name (2+ chars).');
      return;
    }
    setLoading(true);
    setGoogleMsg('Connecting with Google...');
    const res = await loginGoogle(display);
    setLoading(false);
    if (res.success) {
      showToast('Signed in with Google!');
      setActiveModal(null);
    } else {
      setGoogleMsg(res.message);
    }
  };

  const handleLoginSubmit = async () => {
    sounds.playClick();
    if (!loginId.trim() || !loginPass) {
      setLoginMsg({ text: 'Please enter username/email and password.', isErr: true });
      return;
    }
    setLoading(true);
    const res = await loginManual(loginId.trim(), loginPass);
    setLoading(false);
    setLoginMsg({ text: res.message, isErr: !res.success });
    if (res.success) {
      showToast(res.message);
      setTimeout(() => setActiveModal(null), 400);
    }
  };

  const handleRegisterSubmit = async () => {
    sounds.playClick();
    if (!regName.trim() || regName.trim().length < 2) {
      setRegMsg({ text: 'Username must be at least 2 characters.', isErr: true });
      return;
    }
    if (!regPass || regPass.length < 4) {
      setRegMsg({ text: 'Password must be at least 4 characters.', isErr: true });
      return;
    }
    setLoading(true);
    const res = await registerManual(regName.trim(), regEmail.trim(), regPass, regAvatar);
    setLoading(false);
    setRegMsg({ text: res.message, isErr: !res.success });
    if (res.success) {
      showToast('Account created successfully!');
      setTimeout(() => setActiveModal(null), 400);
    }
  };

  return (
    <div id="modal-auth" className="modal-overlay active">
      <div className="modal-card auth-modal-card">
        <div className="auth-header-icon" style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: 54, height: 54, borderRadius: '50%', border: '2px solid #ffd700', overflow: 'hidden' }}>
            <AvatarPortrait avatar={user.avatar} pictureUrl={user.pictureUrl} name={user.username} />
          </div>
        </div>
        <h2 className="modal-title" style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Crown size={20} color="#ffd700" /> PLAYER ACCOUNT
        </h2>
        <p className="modal-subtitle">
          Logged in as: {user.username} ({user.authProvider || 'guest'})
        </p>

        {/* Auth Tabs */}
        <div className="seg-ctrl" id="auth-tabs">
          <button
            className={`seg-btn ${tab === 'google' ? 'active' : ''}`}
            onClick={() => { sounds.playClick(); setTab('google'); }}
          >
            Google
          </button>
          <button
            className={`seg-btn ${tab === 'login' ? 'active' : ''}`}
            onClick={() => { sounds.playClick(); setTab('login'); }}
          >
            Login
          </button>
          <button
            className={`seg-btn ${tab === 'register' ? 'active' : ''}`}
            onClick={() => { sounds.playClick(); setTab('register'); }}
          >
            Create Account
          </button>
        </div>

        {/* Google Tab */}
        {tab === 'google' && (
          <div className="auth-tab-content">
            <p style={{ fontSize: 12, color: '#80d8ff', margin: '10px 0' }}>
              Sign in with Google so opponents can identify you in online matches!
            </p>
            <input
              type="text"
              className="auth-input"
              placeholder="Google Display Name (e.g. Rohan)"
              value={googleName}
              onChange={(e) => setGoogleName(e.target.value)}
              style={{ marginBottom: 10 }}
            />
            <button className="btn-google" disabled={loading} onClick={handleGoogleSubmit}>
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>{loading ? 'Connecting...' : 'Continue with Google'}</span>
            </button>
            <div className="google-bonus-chip">
              <Gift size={14} /> <strong>+5,000 Bonus Coins</strong> on first Google Sign-In!
            </div>
            {googleMsg && (
              <div style={{ fontSize: 12, marginTop: 8, color: '#ffca28' }}>{googleMsg}</div>
            )}
          </div>
        )}

        {/* Login Tab */}
        {tab === 'login' && (
          <div className="auth-tab-content auth-form-fields">
            <input
              type="text"
              className="auth-input"
              placeholder="Username or Email"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
            />
            <input
              type="password"
              className="auth-input"
              placeholder="Password"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
            />
            {loginMsg.text && (
              <div style={{ fontSize: 12, minHeight: 16, color: loginMsg.isErr ? '#ff5252' : '#00e676' }}>
                {loginMsg.text}
              </div>
            )}
            <button className="btn-gold" disabled={loading} onClick={handleLoginSubmit} style={{ width: '100%' }}>
              {loading ? 'Logging in...' : 'LOGIN TO PLAY'}
            </button>
          </div>
        )}

        {/* Register Tab */}
        {tab === 'register' && (
          <div className="auth-tab-content auth-form-fields">
            <input
              type="text"
              className="auth-input"
              maxLength={14}
              placeholder="Display Name (e.g. Raja)"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
            />
            <input
              type="email"
              className="auth-input"
              placeholder="Email (optional)"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
            />
            <input
              type="password"
              className="auth-input"
              placeholder="Password (min 4 chars)"
              value={regPass}
              onChange={(e) => setRegPass(e.target.value)}
            />
            <div className="modal-section" style={{ marginTop: 4 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={13} /> CHOOSE AVATAR PORTRAIT
              </label>
              <div className="avatar-choices-grid">
                {AVATAR_LIST.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    title={av.label}
                    className={`avatar-choice-btn ${regAvatar === av.id ? 'selected' : ''}`}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4 }}
                    onClick={() => { sounds.playClick(); setRegAvatar(av.id); }}
                  >
                    <AvatarPortrait avatar={av.id} size={36} />
                  </button>
                ))}
              </div>
            </div>
            {regMsg.text && (
              <div style={{ fontSize: 12, minHeight: 16, color: regMsg.isErr ? '#ff5252' : '#00e676' }}>
                {regMsg.text}
              </div>
            )}
            <button className="btn-gold" disabled={loading} onClick={handleRegisterSubmit} style={{ width: '100%' }}>
              {loading ? 'Creating Account...' : 'CREATE ACCOUNT'}
            </button>
          </div>
        )}

        {user.authProvider !== 'guest' && (
          <button
            className="btn-cancel"
            style={{ color: '#ff8a80', marginTop: 4, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            onClick={() => {
              sounds.playClick();
              logoutToGuest();
              showToast('Switched back to Guest mode.');
            }}
          >
            <LogOut size={13} /> Sign Out (Switch to Guest)
          </button>
        )}

        <button className="btn-cancel" onClick={handleClose} style={{ marginTop: 4 }}>
          Continue as Current User
        </button>
      </div>
    </div>
  );
}
