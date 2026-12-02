import React from 'react';
import { SlidingPill, TabPanelTransition } from '../../components/ui';
import { useAdminWorkspace } from './useAdminWorkspace';
import AdminTrafficSection from './components/AdminTrafficSection';
import AdminUsersSection from './components/AdminUsersSection';
import AdminQuizSection from './components/AdminQuizSection';
import AdminGlossarySection from './components/AdminGlossarySection';
import AdminInfographicsSection from './components/AdminInfographicsSection';

export default function AdminTab({ currentUser, onClose, onGlossaryChange, visitorStats }) {
  const {
    activeSection,
    setActiveSection,
    sections,
    trafficData,
    loadingTraffic,
    fetchTraffic,
    users,
    loadingUsers,
    fetchUsers,
    handleUpdateRole,
    handleDeleteUser,
    selectedMonth,
    setSelectedMonth,
    questions,
    qCount,
    quizMonthCounts,
    fetchQuestions,
    glossaryTerms,
    fetchGlossary,
    infographics,
    fetchInfographics,
  } = useAdminWorkspace({ visitorStats });

  return (
    <div className="space-y-4 animate-slideUp pb-10">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs lg:text-[13px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
            <span>🛡️</span> Admin Workspace
          </span>
          <h1 className="text-2xl lg:text-3xl font-black text-slate-900 dark:text-white mt-1">Control Panel</h1>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs lg:text-sm font-bold transition flex items-center gap-1.5 active:scale-95 shadow-xs shrink-0"
            aria-label="Exit Admin Panel"
          >
            <span>←</span> Exit
          </button>
        )}
      </div>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="grid grid-cols-5 gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80"
      >
        {sections.map(s => {
          const isActive = activeSection === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSection(s.id)}
              className={`relative py-2.5 lg:py-3.5 px-2 rounded-xl text-center transition-colors duration-150 active:scale-[0.98] flex flex-col items-center justify-center min-h-[48px] lg:min-h-[58px] ${
                isActive
                  ? 'text-white font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-700/40 hover:text-slate-900 dark:hover:text-white font-bold'
              }`}
            >
              {isActive && (
                <SlidingPill
                  layoutId="admin-section-pill"
                  className="rounded-xl bg-emerald-600 shadow-md shadow-emerald-600/25"
                />
              )}
              <div className="relative z-10 text-xs sm:text-sm lg:text-[15px] font-bold leading-tight truncate">{s.label}</div>
              {s.count !== undefined && (
                <div className={`relative z-10 text-[10px] sm:text-xs lg:text-[13px] font-semibold mt-0.5 transition-colors duration-150 ${isActive ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'}`}>
                  ({s.count})
                </div>
              )}
            </button>
          );
        })}
      </div>

      <TabPanelTransition panelKey={activeSection}>
        {activeSection === 'traffic' && (
          <AdminTrafficSection
            trafficData={trafficData}
            visitorStats={visitorStats}
            loadingTraffic={loadingTraffic}
            onRefreshTraffic={fetchTraffic}
          />
        )}

        {activeSection === 'users' && (
          <AdminUsersSection
            users={users}
            currentUser={currentUser}
            loading={loadingUsers}
            onUpdateRole={handleUpdateRole}
            onDeleteUser={handleDeleteUser}
            onRefreshUsers={fetchUsers}
          />
        )}

        {activeSection === 'questions' && (
          <AdminQuizSection
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
            questions={questions}
            qCount={qCount}
            quizMonthCounts={quizMonthCounts}
            onRefreshQuestions={fetchQuestions}
          />
        )}

        {activeSection === 'glossary' && (
          <AdminGlossarySection
            glossaryTerms={glossaryTerms}
            onRefreshGlossary={fetchGlossary}
            onGlossaryChange={onGlossaryChange}
          />
        )}

        {activeSection === 'infographics' && (
          <AdminInfographicsSection
            infographics={infographics}
            onRefreshInfographics={() => fetchInfographics(true)}
          />
        )}
      </TabPanelTransition>
    </div>
  );
}
