import React, { useState } from 'react';
import { Crown, Gift, LogOut, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { sounds } from '../utils/audio';
import { signInWithGoogleNative } from '../utils/googleAuth';
import { AVATAR_LIST, AvatarPortrait, resolveAvatarId } from '../utils/avatars';

function GoogleGIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
    </svg>
  );
}

export default function AuthModal() {
  const { activeModal, setActiveModal, user, loginGoogle, loginManual, registerManual, logoutToGuest, showToast } = useApp();
  const [tab, setTab] = useState('login'); // 'login' | 'register'

  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginMsg, setLoginMsg] = useState({ text: '', isErr: false });

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regAvatar, setRegAvatar] = useState(resolveAvatarId(user.avatar));
  const [regMsg, setRegMsg] = useState({ text: '', isErr: false });

  const [showGoogleConfirm, setShowGoogleConfirm] = useState(false);
  const [googleName, setGoogleName] = useState('');
  const [googleMsg, setGoogleMsg] = useState('');
  const [loading, setLoading] = useState(false);

  if (activeModal !== 'auth') return null;

  const handleClose = () => {
    sounds.playClick();
    setShowGoogleConfirm(false);
    setActiveModal(null);
  };

  const handleGoogleTrigger = async () => {
    sounds.playClick();
    setLoading(true);
    setGoogleMsg('Connecting with Google...');

    const nativeRes = await signInWithGoogleNative();
    if (nativeRes.configured) {
      if (!nativeRes.success) {
        setLoading(false);
        setGoogleMsg(nativeRes.message || 'Google sign-in failed.');
        return;
      }
      const res = await loginGoogle(nativeRes.userInfo);
      setLoading(false);
      if (res.success) {
        showToast('Signed in with Google!');
        setShowGoogleConfirm(false);
        setActiveModal(null);
      } else {
        setGoogleMsg(res.message);
      }
      return;
    }

    setLoading(false);
    setGoogleMsg('');
    const candidate = (tab === 'register' ? regName : loginId).trim();
    if (!showGoogleConfirm && !candidate) {
      setGoogleName(user.authProvider === 'guest' ? '' : user.username);
      setShowGoogleConfirm(true);
      return;
    }

    const display = (googleName || candidate || user.username || '').trim();
    if (display.length < 2) {
      setGoogleMsg('Please enter your Google display name (2+ chars).');
      setShowGoogleConfirm(true);
      return;
    }

    setLoading(true);
    setGoogleMsg('Connecting with Google...');
    const res = await loginGoogle(display);
    setLoading(false);
    if (res.success) {
      showToast('Signed in with Google!');
      setShowGoogleConfirm(false);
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
      setTimeout(() => setActiveModal(null), 350);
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
      setTimeout(() => setActiveModal(null), 350);
    }
  };

  const renderGoogleSection = () => (
    <div style={{ marginTop: 10 }}>
      <div className="divider-subtitle" style={{ margin: '8px 0 10px' }}>
        <span>OR</span>
      </div>

      {showGoogleConfirm && (
        <div style={{ marginBottom: 8 }}>
          <input
            type="text"
            className="auth-input"
            maxLength={14}
            placeholder="Enter Google Display Name (e.g. Rohan)"
            value={googleName}
            onChange={(e) => setGoogleName(e.target.value)}
            autoFocus
          />
        </div>
      )}

      <button className="btn-google" disabled={loading} onClick={handleGoogleTrigger}>
        <GoogleGIcon />
        <span>{loading ? 'Connecting...' : (showGoogleConfirm ? 'Confirm Google Sign-In' : 'Continue with Google')}</span>
      </button>

      <div className="google-bonus-chip" style={{ marginTop: 10 }}>
        <Gift size={14} /> <strong>+500 Bonus Coins</strong> on Google Sign-In!
      </div>

      {googleMsg && (
        <div style={{ fontSize: 12, marginTop: 6, color: '#ffca28' }}>{googleMsg}</div>
      )}
    </div>
  );

  return (
    <div id="modal-auth" className="modal-overlay active">
      <div className="modal-card auth-modal-card royal-modal-card" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <button className="modal-close-x" aria-label="Close" onClick={handleClose}>
          <X size={15} />
        </button>

        <div className="auth-header-icon" style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', border: '2px solid #ffd700', overflow: 'hidden' }}>
            <AvatarPortrait avatar={user.avatar} pictureUrl={user.pictureUrl} name={user.username} />
          </div>
        </div>
        <h2 className="modal-title" style={{ marginTop: 2, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Crown size={19} color="#ffd700" /> PLAYER ACCOUNT
        </h2>
        <p className="modal-subtitle">
          Logged in as: {user.username} ({user.authProvider || 'guest'})
        </p>

        {/* Only 2 Tabs: Login & Create Account */}
        <div className="seg-ctrl royal-tabs" id="auth-tabs">
          <button
            className={`seg-btn ${tab === 'login' ? 'active' : ''}`}
            onClick={() => { sounds.playClick(); setTab('login'); setShowGoogleConfirm(false); setGoogleMsg(''); }}
          >
            Login
          </button>
          <button
            className={`seg-btn ${tab === 'register' ? 'active' : ''}`}
            onClick={() => { sounds.playClick(); setTab('register'); setShowGoogleConfirm(false); setGoogleMsg(''); }}
          >
            Create Account
          </button>
        </div>

        {/* LOGIN TAB (Manual Login + Google Sign-In) */}
        {tab === 'login' && (
          <div className="auth-tab-content auth-form-fields" style={{ marginTop: 12 }}>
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

            {renderGoogleSection()}
          </div>
        )}

        {/* CREATE ACCOUNT TAB (Manual Register + Google Sign-In) */}
        {tab === 'register' && (
          <div className="auth-tab-content auth-form-fields" style={{ marginTop: 12 }}>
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
            <div className="modal-section" style={{ marginTop: 2 }}>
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
                    <AvatarPortrait avatar={av.id} size={34} />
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

            {renderGoogleSection()}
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

        <button className="btn-close-pill" onClick={handleClose} style={{ marginTop: 4 }}>
          Continue as Current User
        </button>
      </div>
    </div>
  );
}
