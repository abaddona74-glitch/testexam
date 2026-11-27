'use client';

import { useEffect } from 'react';
import {
  applyGlassTransparency,
  getStoredGlassTransparency,
} from '@/lib/glass-settings';

/**
 * Syncs persisted glass transparency CSS custom properties across all routes on mount.
 */
export function GlassSync() {
  useEffect(() => {
    applyGlassTransparency(getStoredGlassTransparency());
  }, []);

  return null;
}
