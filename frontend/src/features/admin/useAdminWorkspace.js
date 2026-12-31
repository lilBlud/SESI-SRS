import { useState, useEffect, useCallback, useRef } from 'react';
import { currentMonth } from '../../utils/constants';
import { getInfographics, getGlossary } from '../glossary/glossaryService';
import { getAdminQuizQuestions, getQuizSummary } from '../quiz/quizService';
import { getAllUsers, updateUserRole, deleteUser } from '../../services/userService';
import { getVisitorStats } from '../../services/visitorService';
import { matchesUser } from '../../utils/rbac';

const DEFAULT_MONTH = currentMonth < '2026-01' ? '2026-01' : currentMonth;

/**
 * Coordinates lazy-loaded section state, optimistic user mutations,
 * and refresh handlers for the Admin Control Panel.
 */
export function useAdminWorkspace({ visitorStats } = {}) {
  const [activeSection, setActiveSection] = useState('traffic');
  const loadedSectionsRef = useRef(new Set());
  const [loadedSections, setLoadedSections] = useState({});
  const loadedQuizMonthRef = useRef(null);
  const hasAutoResolvedMonth = useRef(false);

  const [trafficData, setTrafficData] = useState(null);
  const [loadingTraffic, setLoadingTraffic] = useState(false);

  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [questions, setQuestions] = useState([]);
  const [qCount, setQCount] = useState(0);
  const [quizMonthCounts, setQuizMonthCounts] = useState({});
  const [selectedMonth, setSelectedMonth] = useState(DEFAULT_MONTH);

  const [glossaryTerms, setGlossaryTerms] = useState([]);
  const [infographics, setInfographics] = useState([]);

  const markSectionLoaded = useCallback((key) => {
    if (loadedSectionsRef.current.has(key)) return;
    loadedSectionsRef.current.add(key);
    setLoadedSections(prev => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const fetchTraffic = useCallback(async () => {
    setLoadingTraffic(true);
    try {
      const data = await getVisitorStats();
      if (data) setTrafficData(data);
      markSectionLoaded('traffic');
    } catch (e) {
      console.warn('Failed to fetch traffic stats in AdminTab:', e);
    } finally {
      setLoadingTraffic(false);
    }
  }, [markSectionLoaded]);

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const list = await getAllUsers();
      if (Array.isArray(list)) setUsers(list);
      markSectionLoaded('users');
    } catch (err) {
      console.warn('Fetch users error in AdminTab:', err);
    } finally {
      setLoadingUsers(false);
    }
  }, [markSectionLoaded]);

  const handleUpdateRole = async (targetIdOrEmail, newRole) => {
    setUsers(prev =>
      prev.map(u => (matchesUser(u, targetIdOrEmail) ? { ...u, role: newRole } : u))
    );
    try {
      await updateUserRole(targetIdOrEmail, newRole);
      await fetchUsers();
    } catch (err) {
      await fetchUsers();
      throw err;
    }
  };

  const handleDeleteUser = async (userToDelete) => {
    setUsers(prev => prev.filter(u => !matchesUser(u, userToDelete)));
    try {
      await deleteUser(userToDelete);
      await fetchUsers();
    } catch (err) {
      await fetchUsers();
      throw err;
    }
  };

  const fetchQuestions = useCallback(async () => {
    try {
      const shouldResolve = !hasAutoResolvedMonth.current;
      hasAutoResolvedMonth.current = true;
      const [result, summary] = await Promise.all([
        getAdminQuizQuestions(selectedMonth, shouldResolve),
        getQuizSummary().catch(() => [])
      ]);

      const counts = {};
      for (const row of summary || []) {
        const m = row.month || row.Month;
        if (m) counts[m] = (counts[m] || 0) + 1;
      }
      setQuizMonthCounts(counts);

      const resolvedMonth = result.month || selectedMonth;
      loadedQuizMonthRef.current = resolvedMonth;
      markSectionLoaded('questions');

      if (result.month && result.month !== selectedMonth) {
        setSelectedMonth(result.month);
      }
      setQuestions(result.questions || []);
      setQCount(result.count || 0);
    } catch (err) {
      console.warn('Fetch questions error in AdminTab:', err);
    }
  }, [selectedMonth, markSectionLoaded]);

  const fetchGlossary = useCallback(async () => {
    try {
      const direct = await getGlossary({ raw: true });
      if (Array.isArray(direct)) setGlossaryTerms(direct);
      markSectionLoaded('glossary');
    } catch (e) {
      console.warn('Fetch glossary failed in AdminTab:', e);
    }
  }, [markSectionLoaded]);

  const fetchInfographics = useCallback(async (force = false) => {
    try {
      const direct = await getInfographics({ force, raw: true });
      if (Array.isArray(direct)) setInfographics(direct);
      markSectionLoaded('infographics');
    } catch (err) {
      console.warn('Fetch infographics failed in AdminTab:', err);
    }
  }, [markSectionLoaded]);

  useEffect(() => {
    const loaded = loadedSectionsRef.current;
    if (!loaded.has('traffic')) fetchTraffic();
    if (!loaded.has('users')) fetchUsers();
    if (!loaded.has('glossary')) fetchGlossary();
    if (!loaded.has('infographics')) fetchInfographics();
    if (!loaded.has('questions') || loadedQuizMonthRef.current !== selectedMonth) {
      fetchQuestions();
    }
  }, [selectedMonth, fetchTraffic, fetchUsers, fetchQuestions, fetchGlossary, fetchInfographics]);

  const initialUsersCount = trafficData?.uniqueVisitors ?? visitorStats?.uniqueVisitors ?? users.length;

  const sections = [
    { id: 'traffic', label: 'Visitors' },
    { id: 'users', label: 'Users', count: loadedSections.users ? users.length : initialUsersCount },
    { id: 'questions', label: 'Quiz', count: qCount },
    { id: 'glossary', label: 'Dictionary', count: glossaryTerms.length },
    { id: 'infographics', label: 'Posts', count: infographics.length },
  ];

  return {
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
  };
}
