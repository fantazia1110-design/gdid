'use client';

import React from 'react';
import { AppProvider, useApp } from '../components/AppContext';
import { LoginScreen } from '../components/LoginScreen';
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
  const { user, authLoading, activeSection } = useApp();

  if (authLoading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-4 px-4"
        style={{ background: 'var(--bg-base)' }}
      >
        <BravoLogo className="h-10 w-10" />
        <div className="text-center space-y-1">
          <div className="font-display text-[15px] font-bold tracking-[-0.02em]">BRAVO ERP 2027</div>
          <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            جاري تهيئة الجلسة...
          </div>
        </div>
        <div className="w-40 h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--border-subtle)' }}>
          <div className="h-full w-full bravo-skeleton" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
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
      <AppShell>{renderSection()}</AppShell>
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
