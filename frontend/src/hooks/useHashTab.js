import { useState, useEffect, useCallback } from 'react';
import { resolveTabFromHash } from '../utils/constants';

/**
 * Syncs top-level tab navigation with window.location.hash (supporting browser Back/Forward)
 * and scrolls the main container back to top when changing tabs.
 */
export function useHashTab(scrollContainerRef) {
  const [activeTab, setActiveTabState] = useState(() =>
    typeof window !== 'undefined' ? resolveTabFromHash(window.location.hash) : 'home'
  );

  const setActiveTab = useCallback((nextTab) => {
    const target = resolveTabFromHash(nextTab);
    setActiveTabState(target);
    if (typeof window !== 'undefined' && resolveTabFromHash(window.location.hash) !== target) {
      window.location.hash = target;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(resolveTabFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    scrollContainerRef?.current?.scrollTo?.({ top: 0 });
  }, [activeTab, scrollContainerRef]);

  return [activeTab, setActiveTab];
}
