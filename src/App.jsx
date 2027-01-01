import React, { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout.jsx';
import { PlatformStatusBar } from './components/PlatformStatusBar.jsx';
import { ProfileManagerModal } from './components/ProfileManagerModal.jsx';
import { DataAvailabilityModal } from './components/DataAvailabilityModal.jsx';
import { LoadingState, ErrorBanner } from './components/LoadingState.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { AccountAnalysisPage } from './pages/AccountAnalysisPage.jsx';
import { ContestComparisonPage } from './pages/ContestComparisonPage.jsx';
import { SubmissionHistoryPage } from './pages/SubmissionHistoryPage.jsx';
import { api } from './api.js';
import {
  loadLocalProfiles,
  saveLocalProfiles,
  encodeSharePayload,
} from './utils/profileStorage.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('cp-theme');
    return saved ? saved === 'dark' : true;
  });

  const [meta, setMeta] = useState(null);
  const [profiles, setProfiles] = useState(() => loadLocalProfiles().profiles);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shareToast, setShareToast] = useState('');

  const [profilesModalOpen, setProfilesModalOpen] = useState(false);
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [analysisParticipantId, setAnalysisParticipantId] = useState('me');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('cp-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const loadComparison = useCallback(async (targetProfiles, { refresh = false, platform = 'all', quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const comp = await api.getComparisonForProfiles(targetProfiles, { refresh, platform });
      setComparison(comp);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not reach backend API server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    api.getMeta().then(setMeta).catch(() => {});
    loadComparison(profiles, { refresh: false, quiet: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleProfilesChanged = async (nextProfiles, { refresh = false } = {}) => {
    const saved = saveLocalProfiles(nextProfiles);
    setProfiles(saved);
    // Keep URL clean once the user modifies profiles
    if (window.location.search.includes('share=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    await loadComparison(saved, { refresh, quiet: true });
  };

  const handleLoadSample = async () => {
    setRefreshing(true);
    setErrorMsg('');
    try {
      const sample = await api.getSampleProfiles();
      await handleProfilesChanged(sample, { refresh: false });
    } catch (err) {
      setErrorMsg(err.message);
      setRefreshing(false);
    }
  };

  const handleShareLink = async () => {
    const encoded = encodeSharePayload(profiles);
    const url = `${window.location.origin}${window.location.pathname}?share=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareToast('Shareable link copied to clipboard!');
    } catch {
      window.prompt('Copy this shareable comparison link:', url);
    }
    setTimeout(() => setShareToast(''), 2800);
  };

  const handleSelectParticipantForAnalysis = (id) => {
    setAnalysisParticipantId(id);
    setActiveTab('analysis');
  };

  const participantCount = 1 + (profiles?.competitors?.length || 0);
  const hasAnyHandle = [profiles?.me, ...(profiles?.competitors || [])].some((p) =>
    Object.values(p?.handles || {}).some((h) => Boolean(h?.trim()))
  );

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onOpenProfiles={() => setProfilesModalOpen(true)}
      onOpenAvailability={() => setAvailabilityModalOpen(true)}
      onRefreshAll={() => loadComparison(profiles, { refresh: true, quiet: true })}
      onShare={hasAnyHandle ? handleShareLink : null}
      shareToast={shareToast}
      refreshing={refreshing}
      lastGeneratedAt={comparison?.generatedAt}
      darkMode={darkMode}
      onToggleTheme={() => setDarkMode((d) => !d)}
      participantCount={participantCount}
    >
      {errorMsg && (
        <ErrorBanner
          title="Connection error"
          messages={[errorMsg]}
          onRetry={() => loadComparison(profiles, { refresh: false, quiet: true })}
        />
      )}

      {comparison?.platformStatus && (
        <PlatformStatusBar
          platformStatus={comparison.platformStatus}
          onRefreshPlatform={(pid) => loadComparison(profiles, { refresh: true, platform: pid, quiet: true })}
          refreshing={refreshing}
        />
      )}

      {loading ? (
        <LoadingState />
      ) : comparison ? (
        <>
          {activeTab === 'overview' && (
            <OverviewPage
              data={comparison}
              onOpenProfiles={() => setProfilesModalOpen(true)}
              onLoadSample={handleLoadSample}
              onSelectParticipantForAnalysis={handleSelectParticipantForAnalysis}
              onRefreshAll={() => loadComparison(profiles, { refresh: true, quiet: true })}
              refreshing={refreshing}
            />
          )}
          {activeTab === 'analysis' && (
            <AccountAnalysisPage
              data={comparison}
              selectedParticipantId={analysisParticipantId}
              onSelectParticipantId={setAnalysisParticipantId}
            />
          )}
          {activeTab === 'contests' && <ContestComparisonPage data={comparison} />}
          {activeTab === 'submissions' && <SubmissionHistoryPage data={comparison} />}
        </>
      ) : null}

      <ProfileManagerModal
        open={profilesModalOpen}
        onClose={() => setProfilesModalOpen(false)}
        profiles={profiles}
        onChangeProfiles={handleProfilesChanged}
        onLoadSample={handleLoadSample}
      />

      <DataAvailabilityModal
        open={availabilityModalOpen}
        onClose={() => setAvailabilityModalOpen(false)}
        matrix={meta?.dataAvailability || []}
      />
    </Layout>
  );
}
