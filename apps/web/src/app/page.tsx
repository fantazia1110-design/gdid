'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { AppProvider, useApp } from '../components/AppContext';
import { LoginScreen } from '../components/LoginScreen';
import { WorldSelectorScreen } from '../components/WorldSelectorScreen';
import { AppShell } from '../components/AppShell';
import { BravoLogo, ImageLightbox, ToastContainer } from '../components/ui';
import { DashboardView } from '../components/modules/DashboardView';
import { FormulationsView } from '../components/modules/FormulationsView';
import { CostingView } from '../components/modules/CostingView';
import { InventoryView } from '../components/modules/InventoryView';
import { ManufacturingView } from '../components/modules/ManufacturingView';
import { QcView } from '../components/modules/QcView';
import { PurchasingView } from '../components/modules/PurchasingView';
import { SalesView } from '../components/modules/SalesView';
import { PosView } from '../components/modules/PosView';
import { PartnersView } from '../components/modules/PartnersView';
import { AccountingView } from '../components/modules/AccountingView';
import { ReportsView } from '../components/modules/ReportsView';
import { CoursesView } from '../components/modules/CoursesView';
import { ControlPlaneView } from '../components/modules/ControlPlaneView';
import { SyncCenterView } from '../components/modules/SyncCenterView';
import { UpdateCenterView } from '../components/modules/UpdateCenterView';
import { SettingsView } from '../components/modules/SettingsView';

function BravoWorkspace() {
  const { user, authLoading, activeSection, activeWorld } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen bravo-ambient flex flex-col items-center justify-center gap-5 px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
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
    <AppProvider>
      <BravoWorkspace />
    </AppProvider>
  );
}
