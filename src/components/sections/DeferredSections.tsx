"use client";

import dynamic from "next/dynamic";

const loadCertificatesModule = () =>
  import("@/components/sections/Certificates");
const loadProjectsModule = () => import("@/components/sections/Projects");
const loadContactModule = () => import("@/components/sections/Contact");

export const DeferredCertificates = dynamic(() =>
  loadCertificatesModule().then((m) => m.Certificates)
);

export const DeferredProjects = dynamic(() =>
  loadProjectsModule().then((m) => m.Projects)
);

export const DeferredContact = dynamic(() =>
  loadContactModule().then((m) => m.Contact)
);

let preloadPromise: Promise<void> | null = null;

/**
 * Eagerly loads all dynamically split public section bundles inside the Preloader
 * window so Projects, Certificates, and Contact are mounted with zero delay.
 */
export function preloadDeferredSections(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.allSettled([
      loadCertificatesModule(),
      loadProjectsModule(),
      loadContactModule(),
    ]).then(() => undefined);
  }
  return preloadPromise;
}

