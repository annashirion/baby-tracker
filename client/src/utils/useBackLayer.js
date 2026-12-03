import { useEffect, useRef } from 'react';

const HISTORY_STATE_KEY = '__babyTrackerBackLayer';

// Stack of currently open views/layers, in the order they were opened.
const layers = [];
let layerCounter = 0;
let listenerInstalled = false;
// Whether a sentinel history entry is currently trapping the back gesture.
let sentinelActive = false;
let sentinelRemovalPending = false;

function getState() {
  return window.history.state;
}

function isSentinelState(state = getState()) {
  return Boolean(state && state[HISTORY_STATE_KEY]);
}

function pushSentinel() {
  window.history.pushState(
    { ...(getState() || {}), [HISTORY_STATE_KEY]: true },
    ''
  );
  sentinelActive = true;
}

function ensureSentinel() {
  if (layers.length === 0) {
    return;
  }

  if (isSentinelState()) {
    sentinelActive = true;
    return;
  }

  pushSentinel();
}

function removeSentinelIfNeeded() {
  if (layers.length > 0 || sentinelRemovalPending || !sentinelActive) {
    return;
  }

  if (!isSentinelState()) {
    sentinelActive = false;
    return;
  }

  sentinelRemovalPending = true;
  window.history.back();
}

function handlePopState() {
  if (sentinelRemovalPending) {
    sentinelRemovalPending = false;
    sentinelActive = false;
    // A new layer may have opened while the sentinel was being removed.
    ensureSentinel();
    return;
  }

  if (!sentinelActive) {
    return;
  }

  // The user navigated away from the sentinel entry (back gesture/button).
  sentinelActive = false;

  if (layers.length === 0) {
    return;
  }

  const layer = layers.pop();

  // Keep a sentinel on top so the next back gesture closes the next layer.
  ensureSentinel();

  if (layer && layer.onBack) {
    layer.onBack();
  }
}

function installListener() {
  if (listenerInstalled) {
    return;
  }

  listenerInstalled = true;
  window.addEventListener('popstate', handlePopState);
}

function addLayer(layer) {
  installListener();
  layers.push(layer);
  ensureSentinel();
}

function removeLayer(id) {
  const index = layers.findIndex((layer) => layer.id === id);
  if (index === -1) {
    return;
  }

  layers.splice(index, 1);
  removeSentinelIfNeeded();
}

/**
 * Route the browser/phone back action to an in-app handler while `isOpen` is true.
 * Falls back to normal history navigation when no layers are open.
 */
export function useBackLayer(isOpen, onBack) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const layerIdRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const id = ++layerCounter;
    layerIdRef.current = id;
    addLayer({
      id,
      onBack: () => onBackRef.current && onBackRef.current(),
    });

    return () => {
      if (layerIdRef.current !== id) {
        return;
      }
      layerIdRef.current = null;
      removeLayer(id);
    };
  }, [isOpen]);
}
