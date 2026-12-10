'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { MotionConfig, motion } from 'framer-motion';
import { AppProvider, useApp } from '../components/AppContext';
import { LoginScreen } from '../components/LoginScreen';
import { WorldSelectorScreen } from '../components/WorldSelectorScreen';
import { AppShell } from '../components/AppShell';
import { BravoLogo, ImageLightbox, ToastContainer } from '../components/ui';
import { SECTION_LOADERS, scheduleIdleSectionPrefetch } from '../lib/view-loaders';

function ViewChunkSkeleton() {
  return (
    <div className="space-y-4 py-2" aria-busy="true" aria-label="جاري التحميل">
      <div
        className="h-16 rounded-2xl border animate-pulse"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border animate-pulse"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          />
        ))}
      </div>
      <div
        className="h-64 rounded-2xl border animate-pulse"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      />
    </div>
  );
}

const loading = () => <ViewChunkSkeleton />;

const DashboardView = dynamic(SECTION_LOADERS.dashboard, { loading });
const FormulationsView = dynamic(SECTION_LOADERS.formulations, { loading });
const CostingView = dynamic(SECTION_LOADERS.costing, { loading });
const InventoryView = dynamic(SECTION_LOADERS.inventory, { loading });
const ManufacturingView = dynamic(SECTION_LOADERS.manufacturing, { loading });
const QcView = dynamic(SECTION_LOADERS.qc, { loading });
const PurchasingView = dynamic(SECTION_LOADERS.purchasing, { loading });
const SalesView = dynamic(SECTION_LOADERS.sales, { loading });
const PosView = dynamic(SECTION_LOADERS.pos, { loading });
const PartnersView = dynamic(SECTION_LOADERS.partners, { loading });
const AccountingView = dynamic(SECTION_LOADERS.accounting, { loading });
const ReportsView = dynamic(SECTION_LOADERS.reports, { loading });
const CoursesView = dynamic(SECTION_LOADERS.courses, { loading });
const ControlPlaneView = dynamic(SECTION_LOADERS.control_plane, { loading });
const SyncCenterView = dynamic(SECTION_LOADERS.sync_center, { loading });
const UpdateCenterView = dynamic(SECTION_LOADERS.update_center, { loading });
const SettingsView = dynamic(SECTION_LOADERS.settings, { loading });

function BravoWorkspace() {
  const { user, authLoading, activeSection, activeWorld } = useApp();

  // Warm the remaining route chunks lazily during browser idle frames so tab clicks feel instantaneous (0ms)
  useEffect(() => {
    if (!user || !activeWorld) return;
    return scheduleIdleSectionPrefetch(Boolean(user.isSuperAdmin));
  }, [user, activeWorld]);

  if (authLoading) {
    return (
      <div className="min-h-screen bravo-ambient flex flex-col items-center justify-center gap-5 px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex items-center justify-center"
        >
          <span
            className="h-24 w-24 rounded-full border border-dashed opacity-45 bravo-spin-slow"
            style={{ borderColor: 'var(--accent)' }}
          />
          <div
            className="absolute flex h-16 w-16 items-center justify-center rounded-2xl border shadow-2xl"
            style={{
              background: 'linear-gradient(145deg, color-mix(in srgb, var(--accent) 20%, var(--bg-elevated)), var(--bg-surface))',
              borderColor: 'var(--border-strong)',
            }}
          >
            <BravoLogo className="h-9 w-9" />
          </div>
        </motion.div>
        <div className="text-center space-y-1">
          <div className="text-base font-extrabold tracking-tight">
            BRAVO <span className="bravo-text-gradient">ERP 2027</span>
          </div>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            جاري تهيئة الجلسة والتحقق من قاعدة البيانات المعزولة...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
        <ImageLightbox />
      </>
    );
  }

  if (!activeWorld) {
    return (
      <>
        <WorldSelectorScreen />
        <ToastContainer />
        <ImageLightbox />
      </>
    );
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView />;
      case 'formulations':
        return <FormulationsView />;
      case 'costing':
        return <CostingView />;
      case 'inventory':
        return <InventoryView />;
      case 'manufacturing':
        return <ManufacturingView />;
      case 'qc':
        return <QcView />;
      case 'purchasing':
        return <PurchasingView />;
      case 'sales':
        return <SalesView />;
      case 'pos':
        return <PosView />;
      case 'partners':
        return <PartnersView />;
      case 'accounting':
        return <AccountingView />;
      case 'reports':
        return <ReportsView />;
      case 'courses':
        return <CoursesView />;
      case 'control_plane':
        return user.isSuperAdmin ? <ControlPlaneView /> : <DashboardView />;
      case 'sync_center':
        return <SyncCenterView />;
      case 'update_center':
        return user.isSuperAdmin ? <UpdateCenterView /> : <DashboardView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      <AppShell>
        <div key={`${activeWorld}:${activeSection}`} className="bravo-page-enter">
          {renderSection()}
        </div>
      </AppShell>
      <ToastContainer />
      <ImageLightbox />
    </>
  );
}

export default function HomePage() {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
    >
      <AppProvider>
        <BravoWorkspace />
      </AppProvider>
    </MotionConfig>
  );
}
